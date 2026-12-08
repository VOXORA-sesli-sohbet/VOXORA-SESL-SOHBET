import base64
from copy import deepcopy
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).resolve().parents[1] / "verify_release.py"
spec = importlib.util.spec_from_file_location("verify_release", SCRIPT)
checks = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checks)

REPO = "VOXORA-sesli-sohbet/VOXORA-SESL-SOHBET"
SHA = "d" * 40
RUN_ID = 123456
GRADLE = """android {
    defaultConfig {
        applicationId 'com.voxlive.app.preview'
        versionCode 24
        versionName '0.14.6'
    }
}
"""


def firebase_config(sha1="a" * 40):
    return {
        "project_info": {"project_id": "voxlive-9be45", "project_number": "594257974469"},
        "client": [{
            "client_info": {"android_client_info": {"package_name": checks.PACKAGE}},
            "oauth_client": [
                {"client_type": 3, "client_id": "fixture.apps.googleusercontent.com"},
                {"client_type": 1, "android_info": {
                    "package_name": checks.PACKAGE, "certificate_hash": sha1}},
            ],
        }],
    }


def source_fixtures():
    run = {
        "id": RUN_ID, "repository": {"id": 22, "full_name": REPO},
        "head_repository": {"id": 22, "full_name": REPO},
        "path": checks.WORKFLOW, "event": "workflow_dispatch", "head_branch": "main",
        "status": "completed", "conclusion": "success", "head_sha": SHA,
    }
    job = {"name": "signed-apk", "run_id": RUN_ID, "status": "completed", "conclusion": "success"}
    artifact = {
        "id": 456, "name": checks.ARTIFACT, "expired": False, "size_in_bytes": 1024,
        "workflow_run": {"id": RUN_ID, "repository_id": 22, "head_repository_id": 22,
                         "head_sha": SHA, "head_branch": "main"},
    }
    return run, job, artifact


class FirebaseSigningTests(unittest.TestCase):
    def test_existing_certificate_matches_colon_uppercase_or_plain_hash(self):
        checks.validate_firebase(firebase_config(), ":".join(["AA"] * 20))
        checks.validate_firebase(firebase_config(":".join(["AA"] * 20)), "a" * 40)

    def test_duplicate_matching_android_clients_are_rejected(self):
        cfg = firebase_config()
        cfg["client"].append(deepcopy(cfg["client"][0]))
        with self.assertRaisesRegex(checks.ValidationError, "Duplicate"):
            checks.validate_firebase(cfg, "a" * 40)
        cfg["client"][0]["oauth_client"][1]["android_info"]["certificate_hash"] = "b" * 40
        with self.assertRaisesRegex(checks.ValidationError, "Duplicate"):
            checks.validate_firebase(cfg, "a" * 40)

    def test_wrong_certificate_or_package_cannot_use_another_oauth_client(self):
        cases = []
        cfg = firebase_config("b" * 40)
        cases.append(cfg)
        cfg = firebase_config()
        cfg["client"][0]["oauth_client"][1]["android_info"]["package_name"] = "com.other.app"
        cases.append(cfg)
        cfg = firebase_config()
        cfg["client"][0]["oauth_client"][1]["client_type"] = 3
        cases.append(cfg)
        cfg = firebase_config()
        cfg["client"][0]["oauth_client"].pop(0)
        cases.append(cfg)
        cfg = firebase_config()
        cfg["project_info"]["project_id"] = "another-project"
        cases.append(cfg)
        for cfg in cases:
            with self.subTest(config=cases.index(cfg)), self.assertRaises(checks.ValidationError):
                checks.validate_firebase(cfg, "a" * 40)

    def test_cli_checks_exported_certificate_and_does_not_print_config(self):
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            cert = b"fixture-exported-certificate"
            certificate = folder / "certificate.der"
            certificate.write_bytes(cert)
            config = folder / "google-services.json"
            cfg = firebase_config(hashlib.sha1(cert).hexdigest())
            cfg["fixture_private_value"] = "MUST-NOT-APPEAR-IN-OUTPUT"
            config.write_text(json.dumps(cfg), encoding="utf-8")
            command = [sys.executable, str(SCRIPT), "firebase", "--config", str(config),
                       "--certificate", str(certificate)]
            ok = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(ok.returncode, 0)
            certificate.write_bytes(b"a-different-certificate")
            failed = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(failed.returncode, 1)
            self.assertIn("release signing certificate", failed.stderr.lower())
            self.assertNotIn(cfg["fixture_private_value"], ok.stdout + ok.stderr + failed.stdout + failed.stderr)


class ReleaseSourceTests(unittest.TestCase):
    def test_empty_or_malicious_run_id_is_rejected_before_api_access(self):
        def no_api(*args, **kwargs):
            self.fail("Invalid input must not reach GitHub")
        for value in ["", "0", "../other", "123\nmalicious=1", "$(echo invalid)"]:
            with self.subTest(value=value), self.assertRaises(checks.ValidationError):
                checks.release_source(REPO, value, no_api)

    def test_repository_path_segments_are_rejected_before_api_access(self):
        def no_api(*args, **kwargs):
            self.fail("Invalid repository must not reach GitHub")
        for value in ["../repo", "./repo", "owner/..", "owner/.", "owner/repo/extra", "owner/repo?x=1"]:
            with self.subTest(value=value), self.assertRaises(checks.ValidationError):
                checks.release_source(value, str(RUN_ID), no_api)

    def test_wrong_repo_branch_workflow_or_unsuccessful_run_is_rejected(self):
        run, _, _ = source_fixtures()
        changes = [
            {"id": RUN_ID + 1}, {"head_branch": "feature/test"},
            {"path": ".github/workflows/build-apk.yml"}, {"event": "pull_request"},
            {"conclusion": "failure"}, {"status": "in_progress"},
            {"repository": {"id": 23, "full_name": "other/repo"}},
            {"head_repository": {"id": 23, "full_name": "other/repo"}},
            {"head_sha": "main\ninjected=value"},
        ]
        for change in changes:
            with self.subTest(change=change), self.assertRaises(checks.ValidationError):
                checks.validate_run({**run, **change}, REPO, str(RUN_ID))

    def test_successful_other_job_does_not_count_as_a_signed_build(self):
        _, job, _ = source_fixtures()
        for jobs in [[], [{**job, "name": "render-firebase"}],
                     [{**job, "conclusion": "skipped"}], [job, job],
                     [{**job, "run_id": RUN_ID + 1}]]:
            with self.subTest(jobs=jobs), self.assertRaises(checks.ValidationError):
                checks.validate_signed_job(jobs, RUN_ID)

    def test_expired_duplicate_or_mismatched_artifacts_are_rejected(self):
        run, _, artifact = source_fixtures()
        wrong_origin = deepcopy(artifact)
        wrong_origin["workflow_run"]["head_sha"] = "b" * 40
        for artifacts in [[], [{**artifact, "expired": True}], [artifact, artifact],
                          [{**artifact, "size_in_bytes": 0}], [wrong_origin]]:
            with self.subTest(artifacts=artifacts), self.assertRaises(checks.ValidationError):
                checks.validate_artifact(artifacts, run)

    def test_version_comes_from_the_selected_commit_and_has_no_shell_content(self):
        self.assertEqual(checks.android_version(GRADLE), ("0.14.6", 24))
        invalid = [
            GRADLE.replace("0.14.6", "$(echo bad)"),
            GRADLE.replace("versionCode 24", "versionCode 0"),
            GRADLE.replace(checks.PACKAGE, "com.other.app"),
            GRADLE + "\nversionName '9.9.9'\n",
        ]
        for gradle in invalid:
            with self.subTest(gradle=gradle), self.assertRaises(checks.ValidationError):
                checks.android_version(gradle)

    def test_metadata_flow_uses_the_validated_sha_and_artifact_id(self):
        run, job, artifact = source_fixtures()
        requested = []
        def api(path, paginated=False, allow_missing=False):
            requested.append(path)
            if path.endswith(f"/actions/runs/{RUN_ID}"):
                return run
            if path.endswith("/git/ref/heads/main"):
                return {"ref": "refs/heads/main", "object": {"type": "commit", "sha": SHA}}
            if "/jobs?" in path:
                return [{"jobs": [job]}]
            if "/artifacts?" in path:
                return [{"artifacts": [artifact]}]
            if "/contents/" in path:
                self.assertTrue(path.endswith("?ref=" + SHA))
                return {"type": "file", "path": "app/build.gradle", "encoding": "base64",
                        "content": base64.b64encode(GRADLE.encode()).decode()}
            self.assertTrue(path.endswith("/git/ref/tags/v0.14.6"))
            self.assertTrue(allow_missing)
            return None
        result = checks.release_source(REPO, str(RUN_ID), api)
        self.assertEqual(result, {"run_id": str(RUN_ID), "commit": SHA, "version": "0.14.6",
                                 "version_code": "24", "tag": "v0.14.6", "artifact_id": "456"})
        self.assertEqual(len(requested), 6)

    def test_main_may_advance_but_source_must_remain_an_ancestor(self):
        head = "a" * 40
        comparison = {"status": "ahead", "behind_by": 0,
                      "base_commit": {"sha": SHA}, "merge_base_commit": {"sha": SHA}}
        def api(path, **kwargs):
            if path.endswith("/git/ref/heads/main"):
                return {"ref": "refs/heads/main", "object": {"type": "commit", "sha": head}}
            self.assertEqual(path, f"repos/{REPO}/compare/{SHA}...{head}?per_page=1")
            return comparison
        checks.ensure_main_ancestor(api, REPO, SHA)
        for changed in [{"status": "diverged"}, {"status": "behind"}, {"behind_by": 1},
                        {"merge_base_commit": {"sha": "b" * 40}}, {"base_commit": {"sha": head}}]:
            original = deepcopy(comparison)
            comparison.update(changed)
            with self.subTest(changed=changed), self.assertRaisesRegex(checks.ValidationError, "ancestor"):
                checks.ensure_main_ancestor(api, REPO, SHA)
            comparison.clear()
            comparison.update(original)

    def test_downloaded_source_cannot_change_before_publication(self):
        metadata = {"commit": SHA, "artifact_id": "456"}
        checks.verify_expected_source(metadata, None, None)
        checks.verify_expected_source(metadata, SHA, "456")
        for commit, artifact in [("a" * 40, "456"), (SHA, "789"), (None, "456"), (SHA, None)]:
            with self.subTest(commit=commit, artifact=artifact), self.assertRaises(checks.ValidationError):
                checks.verify_expected_source(metadata, commit, artifact)

    def test_existing_tag_cannot_be_repointed_to_a_different_build(self):
        def api(path, **kwargs):
            return {"ref": "refs/tags/v0.14.6", "object": {"type": "commit", "sha": "b" * 40}}
        with self.assertRaisesRegex(checks.ValidationError, "different commit"):
            checks.ensure_tag_target(api, REPO, "v0.14.6", SHA)

    def test_annotated_tag_must_resolve_to_the_selected_commit(self):
        target = SHA
        def api(path, **kwargs):
            if "/git/ref/" in path:
                return {"ref": "refs/tags/v0.14.6", "object": {"type": "tag", "sha": "a" * 40}}
            return {"object": {"type": "commit", "sha": target}}
        checks.ensure_tag_target(api, REPO, "v0.14.6", SHA)
        target = "b" * 40
        with self.assertRaisesRegex(checks.ValidationError, "different commit"):
            checks.ensure_tag_target(api, REPO, "v0.14.6", SHA)

    def test_invalid_source_base64_is_rejected(self):
        run, job, artifact = source_fixtures()
        def api(path, **kwargs):
            if path.endswith(f"/actions/runs/{RUN_ID}"):
                return run
            if path.endswith("/git/ref/heads/main"):
                return {"ref": "refs/heads/main", "object": {"type": "commit", "sha": SHA}}
            if "/jobs?" in path:
                return [{"jobs": [job]}]
            if "/artifacts?" in path:
                return [{"artifacts": [artifact]}]
            return {"type": "file", "path": "app/build.gradle", "encoding": "base64", "content": "%%%"}
        with self.assertRaises(ValueError):
            checks.release_source(REPO, str(RUN_ID), api)

    def test_github_request_timeout_never_echoes_credentials(self):
        error = subprocess.TimeoutExpired(["gh", "api", "fixture"], 30,
                                          output="MUST-NOT-APPEAR", stderr="MUST-NOT-APPEAR")
        with patch.object(checks.subprocess, "run", side_effect=error) as execute:
            with self.assertRaisesRegex(checks.ValidationError, "timed out") as caught:
                checks.github_json("repos/owner/repo")
        self.assertEqual(execute.call_args.kwargs["timeout"], 30)
        self.assertNotIn("MUST-NOT-APPEAR", str(caught.exception))


class DownloadedApkTests(unittest.TestCase):
    def test_observed_versioned_apksigner_output_accepts_one_existing_signer(self):
        badging = "package: name='com.voxlive.app.preview' versionCode='24' versionName='0.14.6'\n"
        signature = ("Verifies\nVerified using v3 scheme (APK Signature Scheme v3): true\n"
                     "Number of signers: 1\nV3.0 Signer: certificate SHA-256 digest: "
                     + checks.RELEASE_CERT_SHA256 + "\n")
        checks.validate_apk_output(signature, badging, "0.14.6", "24")
        checks.validate_apk_output(signature.replace("V3.0", "V3.1"), badging, "0.14.6", "24")
        both_schemes = signature + "V3.1 Signer: certificate SHA-256 digest: " + checks.RELEASE_CERT_SHA256 + "\n"
        checks.validate_apk_output(both_schemes, badging, "0.14.6", "24")

    def test_versioned_output_cannot_hide_extra_signers_or_certificates(self):
        badging = "package: name='com.voxlive.app.preview' versionCode='24' versionName='0.14.6'\n"
        signature = "Number of signers: 1\nV3.0 Signer: certificate SHA-256 digest: " + checks.RELEASE_CERT_SHA256 + "\n"
        for report in [
            signature.replace("signers: 1", "signers: 2"),
            signature.replace("Number of signers: 1\n", ""),
            signature + "Number of signers: 1\n",
            signature.replace("V3.0", "V4.0"),
            signature + "V3.1 Signer: certificate SHA-256 digest: " + "b" * 64 + "\n",
            signature + "Signer #2 certificate SHA-256 digest: " + checks.RELEASE_CERT_SHA256 + "\n",
            signature.replace(checks.RELEASE_CERT_SHA256, "malformed-digest"),
        ]:
            with self.subTest(report=report), self.assertRaises(checks.ValidationError):
                checks.validate_apk_output(report, badging, "0.14.6", "24")

    def test_verified_certificate_package_and_version_must_all_match(self):
        signature = "Signer #1 certificate SHA-256 digest: " + checks.RELEASE_CERT_SHA256 + "\n"
        badging = "package: name='com.voxlive.app.preview' versionCode='24' versionName='0.14.6'\n"
        checks.validate_apk_output(signature, badging, "0.14.6", "24")
        for sig, package in [
            (signature.replace(checks.RELEASE_CERT_SHA256, "b" * 64), badging),
            (signature + signature.replace("#1", "#2"), badging),
            (signature, badging.replace(checks.PACKAGE, "com.other.app")),
            (signature, badging.replace("0.14.6", "0.14.5")),
            (signature, badging.replace("'24'", "'23'")),
        ]:
            with self.subTest(sig=sig, package=package), self.assertRaises(checks.ValidationError):
                checks.validate_apk_output(sig, package, "0.14.6", "24")

    def test_invalid_signature_tool_result_stops_before_package_check(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            package = root / "VOXLIVE.apk"
            package.write_bytes(b"not-a-signed-apk")
            build_tools = root / "build-tools" / "35.0.0"
            build_tools.mkdir(parents=True)
            for name in ["aapt2", "apksigner"]:
                tool = build_tools / name
                tool.write_text("#!/bin/sh\nexit 1\n", encoding="utf-8")
                tool.chmod(0o700)
            with patch.object(checks.subprocess, "run", return_value=subprocess.CompletedProcess([], 1, "", "")) as execute:
                with self.assertRaisesRegex(checks.ValidationError, "verification failed"):
                    checks.verify_apk(package, root, "0.14.6", "24")
            self.assertEqual(execute.call_count, 1)


if __name__ == "__main__":
    unittest.main()
