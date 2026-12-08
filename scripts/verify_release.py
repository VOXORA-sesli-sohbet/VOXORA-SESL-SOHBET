#!/usr/bin/env python3
"""Validate existing signing configuration and the source of a phone APK release."""

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys


PACKAGE = "com.voxlive.app.preview"
WORKFLOW = ".github/workflows/phone-release.yml"
ARTIFACT = "VOXLIVE-Signed-APK"
# Public certificate of the existing owner-provided release key, not a secret.
RELEASE_CERT_SHA256 = "a17b82a2b0b8f821d6d97b65c5a5e2d4c7dedfa5e81497d703a41ac40408faa4"


class ValidationError(ValueError):
    pass


def require(condition, message):
    if not condition:
        raise ValidationError(message)


def fingerprint(value):
    value = str(value).replace(":", "").lower()
    require(bool(re.fullmatch(r"[0-9a-f]{40}", value)), "Invalid signing SHA-1.")
    return value


def validate_repository(repository):
    require(isinstance(repository, str)
            and bool(re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repository))
            and all(part not in {".", ".."} for part in repository.split("/")),
            "Invalid repository.")


def validate_firebase(config, signing_sha1):
    project = config.get("project_info", {})
    require(project.get("project_id") == "voxlive-9be45", "Unexpected Firebase project.")
    require(str(project.get("project_number")) == "594257974469",
            "Unexpected Firebase project number.")
    expected = fingerprint(signing_sha1)
    clients = [
        client for client in config.get("client", [])
        if client.get("client_info", {}).get("android_client_info", {}).get("package_name") == PACKAGE
    ]
    require(clients, "Missing VOXLIVE preview Android application in Firebase.")
    require(len(clients) == 1, "Duplicate VOXLIVE preview Android clients in Firebase configuration.")
    for client in clients:
        oauth = client.get("oauth_client", [])
        web = any(item.get("client_type") == 3 and
                  str(item.get("client_id", "")).endswith(".apps.googleusercontent.com")
                  for item in oauth)
        android = any(
            item.get("client_type") == 1
            and item.get("android_info", {}).get("package_name") == PACKAGE
            and str(item.get("android_info", {}).get("certificate_hash", "")).replace(":", "").lower() == expected
            for item in oauth
        )
        if web and android:
            return
    raise ValidationError(
        "The release signing certificate is missing from this Firebase Android OAuth configuration. "
        "Keep the existing signing key; register its SHA-1 in Firebase and refresh "
        "FIREBASE_GOOGLE_SERVICES_JSON_B64."
    )


def validate_run(run, repository, run_id):
    validate_repository(repository)
    require(bool(re.fullmatch(r"[1-9][0-9]*", str(run_id))),
            "Set signed_run_id to the successful main signed-apk workflow run ID.")
    require(run.get("id") == int(run_id), "Workflow run ID does not match.")
    source_repo = run.get("repository", {})
    head_repo = run.get("head_repository", {})
    require(source_repo.get("full_name", "").lower() == repository.lower()
            and head_repo.get("full_name", "").lower() == repository.lower()
            and isinstance(source_repo.get("id"), int)
            and source_repo.get("id") == head_repo.get("id"),
            "Workflow run must belong to this repository, not a fork.")
    require(run.get("path") == WORKFLOW and run.get("event") == "workflow_dispatch",
            "Choose a run of VOXLIVE phone deployment files.")
    require(run.get("head_branch") == "main", "Signed release source must be built from main.")
    require(run.get("status") == "completed" and run.get("conclusion") == "success",
            "Signed release source must have completed successfully.")
    sha = run.get("head_sha", "")
    require(bool(re.fullmatch(r"[0-9a-f]{40}", sha)), "Invalid source commit.")
    return sha


def validate_signed_job(jobs, run_id):
    matching = [job for job in jobs if job.get("name") == "signed-apk"]
    require(len(matching) == 1 and matching[0].get("run_id") == int(run_id)
            and matching[0].get("status") == "completed"
            and matching[0].get("conclusion") == "success",
            "The selected run has no successful signed-apk job.")


def validate_artifact(artifacts, run):
    matching = [item for item in artifacts if item.get("name") == ARTIFACT
                and item.get("expired") is False]
    require(len(matching) == 1, "Choose a run with exactly one unexpired VOXLIVE-Signed-APK artifact.")
    item = matching[0]
    origin = item.get("workflow_run", {})
    require(isinstance(item.get("id"), int) and item["id"] > 0
            and isinstance(item.get("size_in_bytes"), int) and item["size_in_bytes"] > 0
            and origin.get("id") == run["id"] and origin.get("head_sha") == run["head_sha"]
            and origin.get("head_branch") == "main"
            and origin.get("repository_id") == run["repository"]["id"]
            and origin.get("head_repository_id") == run["repository"]["id"],
            "Signed artifact metadata does not match the selected run.")
    return item["id"]


def android_version(gradle):
    packages = re.findall(r"(?m)^\s*applicationId\s+['\"]([^'\"]+)['\"]\s*$", gradle)
    versions = re.findall(r"(?m)^\s*versionName\s+['\"]([^'\"]+)['\"]\s*$", gradle)
    codes = re.findall(r"(?m)^\s*versionCode\s+([0-9]+)\s*$", gradle)
    require(packages == [PACKAGE], "Source commit has an unexpected Android package.")
    require(len(versions) == 1 and bool(re.fullmatch(
        r"[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?", versions[0])),
        "Source commit must contain one safe Android versionName.")
    require(len(codes) == 1 and 0 < int(codes[0]) <= 2100000000,
            "Source commit must contain one valid Android versionCode.")
    return versions[0], int(codes[0])


def github_json(path, paginated=False, allow_missing=False):
    command = ["gh", "api", path]
    if paginated:
        command += ["--paginate", "--slurp"]
    try:
        result = subprocess.run(command, capture_output=True, text=True, check=False, timeout=30)
    except subprocess.TimeoutExpired:
        raise ValidationError("GitHub metadata request timed out. Retry without changing the signing key.") from None
    if result.returncode:
        # Never echo API bodies, command environment, or credential-related output.
        status = re.search(r"HTTP (\d{3})", result.stderr)
        if allow_missing and status and status.group(1) == "404":
            return None
        suffix = f" (HTTP {status.group(1)})" if status else ""
        raise ValidationError("GitHub metadata could not be read" + suffix +
                              "; check the existing repository token permissions.")
    return json.loads(result.stdout)


def ensure_main_ancestor(api, repository, commit):
    ref = api(f"repos/{repository}/git/ref/heads/main")
    target = ref.get("object", {})
    head = target.get("sha", "")
    require(ref.get("ref") == "refs/heads/main" and target.get("type") == "commit"
            and bool(re.fullmatch(r"[0-9a-f]{40}", head)), "Could not verify the current main branch.")
    if head == commit:
        return
    comparison = api(f"repos/{repository}/compare/{commit}...{head}?per_page=1")
    require(comparison.get("status") in {"ahead", "identical"}
            and comparison.get("behind_by") == 0
            and comparison.get("base_commit", {}).get("sha") == commit
            and comparison.get("merge_base_commit", {}).get("sha") == commit,
            "The signed source commit is no longer an ancestor of main. Do not publish it.")


def ensure_tag_target(api, repository, tag, commit):
    ref = api(f"repos/{repository}/git/ref/tags/{tag}", allow_missing=True)
    if ref is None:
        return
    require(ref.get("ref") == f"refs/tags/{tag}", "Unexpected existing release tag.")
    target = ref.get("object", {})
    for _ in range(8):
        sha = target.get("sha", "")
        require(bool(re.fullmatch(r"[0-9a-f]{40}", sha)), "Invalid existing release tag.")
        if target.get("type") == "commit":
            require(sha == commit, "This version tag already points to a different commit. Do not overwrite it.")
            return
        require(target.get("type") == "tag", "Unexpected existing release tag target.")
        target = api(f"repos/{repository}/git/tags/{sha}").get("object", {})
    raise ValidationError("Existing release tag nesting is invalid.")


def release_source(repository, run_id, api=github_json):
    # Validate user input before composing any API path.
    validate_repository(repository)
    require(bool(re.fullmatch(r"[1-9][0-9]*", str(run_id))),
            "Set signed_run_id to the successful main signed-apk workflow run ID.")
    base = f"repos/{repository}"
    run = api(f"{base}/actions/runs/{run_id}")
    commit = validate_run(run, repository, run_id)
    ensure_main_ancestor(api, repository, commit)
    jobs = api(f"{base}/actions/runs/{run_id}/jobs?filter=latest&per_page=100", paginated=True)
    validate_signed_job([job for page in jobs for job in page["jobs"]], run_id)
    pages = api(f"{base}/actions/runs/{run_id}/artifacts?per_page=100", paginated=True)
    artifact_id = validate_artifact([item for page in pages for item in page["artifacts"]], run)
    source = api(f"{base}/contents/app/build.gradle?ref={commit}")
    require(source.get("type") == "file" and source.get("path") == "app/build.gradle"
            and source.get("encoding") == "base64", "Could not verify the source Android configuration.")
    gradle = base64.b64decode("".join(source["content"].split()), validate=True).decode("utf-8")
    version, code = android_version(gradle)
    tag = "v" + version
    ensure_tag_target(api, repository, tag, commit)
    return {"run_id": str(run_id), "commit": commit, "version": version,
            "version_code": str(code), "tag": tag, "artifact_id": str(artifact_id)}


def verify_expected_source(metadata, commit, artifact_id):
    if commit is not None or artifact_id is not None:
        require(commit == metadata["commit"] and artifact_id == metadata["artifact_id"],
                "Release source changed after download. Do not publish this APK.")


def validate_apk_output(signatures, badging, version, version_code):
    error = "The APK does not use the single existing VOXLIVE release signing certificate."
    lines = [line.strip() for line in signatures.splitlines()]
    counts = [line.split(":", 1)[1].strip() for line in lines if line.startswith("Number of signers:")]
    require(not counts or counts == ["1"], error)
    certificates, numbered_signers = set(), set()
    versioned = False
    for line in lines:
        if "certificate SHA-256 digest:" not in line or not (
                line.startswith("Signer #") or re.match(r"V[0-9]", line)):
            continue
        match = re.fullmatch(
            r"(?:Signer #([1-9][0-9]*)|V(3\.[01]) Signer:) certificate SHA-256 digest: ([0-9a-fA-F:]+)",
            line)
        require(match is not None, error)
        if match.group(1):
            numbered_signers.add(int(match.group(1)))
        else:
            versioned = True
        certificates.add(match.group(3).replace(":", "").lower())
    # Newer apksigner reports a certificate for each verified V3 scheme. Those
    # reports may repeat the same signer, but must never introduce a second key.
    require(certificates == {RELEASE_CERT_SHA256} and numbered_signers <= {1}
            and (counts == ["1"] if versioned else numbered_signers == {1}), error)
    packages = re.findall(r"(?m)^package: (.+)$", badging)
    require(len(packages) == 1, "The downloaded APK has no unambiguous Android package metadata.")
    values = dict(re.findall(r"([A-Za-z][A-Za-z0-9]*)='([^']*)'", packages[0]))
    require(values.get("name") == PACKAGE and values.get("versionName") == version
            and values.get("versionCode") == str(version_code),
            "The downloaded APK package or version does not match the selected source commit.")


def verify_apk(apk, sdk_root, version, version_code):
    package = Path(apk)
    require(package.is_file() and not package.is_symlink() and package.stat().st_size > 0,
            "The signed APK is missing or invalid.")
    build_tools = Path(sdk_root) / "build-tools"
    candidates = [path for path in build_tools.iterdir()
                  if re.fullmatch(r"[0-9]+(?:\.[0-9]+){1,2}", path.name)
                  and all((path / tool).is_file() and os.access(path / tool, os.X_OK)
                          for tool in ("apksigner", "aapt2"))]
    require(candidates, "Android build tools are unavailable; no APK was published.")
    latest = max(candidates, key=lambda path: tuple(int(part) for part in path.name.split(".")))
    reports = []
    for tool, arguments in (("apksigner", ["verify", "--verbose", "--print-certs"]),
                            ("aapt2", ["dump", "badging"])):
        try:
            result = subprocess.run([str(latest / tool), *arguments, str(package)],
                                    capture_output=True, text=True, check=False, timeout=30)
        except subprocess.TimeoutExpired:
            raise ValidationError("Android APK verification timed out; no APK was published.") from None
        require(result.returncode == 0, "Android signature or package verification failed; no APK was published.")
        reports.append(result.stdout)
    validate_apk_output(*reports, version, version_code)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    firebase = commands.add_parser("firebase")
    firebase.add_argument("--config", required=True)
    firebase.add_argument("--certificate", required=True)
    release = commands.add_parser("source")
    release.add_argument("--repository", required=True)
    release.add_argument("--run-id", required=True)
    release.add_argument("--expected-commit")
    release.add_argument("--expected-artifact-id")
    apk = commands.add_parser("apk")
    apk.add_argument("--apk", required=True)
    apk.add_argument("--sdk-root", required=True)
    apk.add_argument("--version", required=True)
    apk.add_argument("--version-code", required=True)
    args = parser.parse_args()
    try:
        if args.command == "firebase":
            config = json.loads(Path(args.config).read_text(encoding="utf-8"))
            certificate = Path(args.certificate).read_bytes()
            require(bool(certificate), "The existing signing certificate could not be read.")
            require(hashlib.sha256(certificate).hexdigest() == RELEASE_CERT_SHA256,
                    "The release signing certificate does not match the existing VOXLIVE key. "
                    "Keep the existing signing key.")
            validate_firebase(config, hashlib.sha1(certificate).hexdigest())
            print("Release signing certificate matches Firebase Android OAuth.")
        elif args.command == "apk":
            verify_apk(args.apk, args.sdk_root, args.version, args.version_code)
            print("Downloaded APK signature, Android package and version match the selected release.")
        else:
            metadata = release_source(args.repository, args.run_id)
            verify_expected_source(metadata, args.expected_commit, args.expected_artifact_id)
            output = os.environ.get("GITHUB_OUTPUT")
            require(bool(output), "GITHUB_OUTPUT is required.")
            with open(output, "a", encoding="utf-8") as stream:
                for key, value in metadata.items():
                    stream.write(f"{key}={value}\n")
            print(f"Verified signed build {metadata['run_id']} for version {metadata['version']} "
                  f"at commit {metadata['commit']}.")
    except ValidationError as error:
        print(f"::error::{error}", file=sys.stderr)
        return 1
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        print("::error::Release verification failed: invalid or unreadable input. No credentials were printed.",
              file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
