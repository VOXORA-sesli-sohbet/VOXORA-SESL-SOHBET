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


class ValidationError(ValueError):
    pass


def require(condition, message):
    if not condition:
        raise ValidationError(message)


def fingerprint(value):
    value = str(value).replace(":", "").lower()
    require(bool(re.fullmatch(r"[0-9a-f]{40}", value)), "Invalid signing SHA-1.")
    return value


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
    require(bool(re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repository)),
            "Invalid repository.")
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
    result = subprocess.run(command, capture_output=True, text=True, check=False)
    if result.returncode:
        # Never echo API bodies, command environment, or credential-related output.
        status = re.search(r"HTTP (\d{3})", result.stderr)
        if allow_missing and status and status.group(1) == "404":
            return None
        suffix = f" (HTTP {status.group(1)})" if status else ""
        raise ValidationError("GitHub metadata could not be read" + suffix +
                              "; check the existing repository token permissions.")
    return json.loads(result.stdout)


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
    require(bool(re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repository)),
            "Invalid repository.")
    require(bool(re.fullmatch(r"[1-9][0-9]*", str(run_id))),
            "Set signed_run_id to the successful main signed-apk workflow run ID.")
    base = f"repos/{repository}"
    run = api(f"{base}/actions/runs/{run_id}")
    commit = validate_run(run, repository, run_id)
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    firebase = commands.add_parser("firebase")
    firebase.add_argument("--config", required=True)
    firebase.add_argument("--certificate", required=True)
    release = commands.add_parser("source")
    release.add_argument("--repository", required=True)
    release.add_argument("--run-id", required=True)
    args = parser.parse_args()
    try:
        if args.command == "firebase":
            config = json.loads(Path(args.config).read_text(encoding="utf-8"))
            certificate = Path(args.certificate).read_bytes()
            require(bool(certificate), "The existing signing certificate could not be read.")
            validate_firebase(config, hashlib.sha1(certificate).hexdigest())
            print("Release signing certificate matches Firebase Android OAuth.")
        else:
            metadata = release_source(args.repository, args.run_id)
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
