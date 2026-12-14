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
        self.assertEqual(len(requested), 5)

    def test_existing_tag_cannot_be_repointed_to_a_different_build(self):
        def api(path, **kwargs):
            return {"ref": "refs/tags/v0.14.6", "object": {"type": "commit", "sha": "b" * 40}}
        with self.assertRaisesRegex(checks.ValidationError, "different commit"):
            checks.ensure_tag_target(api, REPO, "v0.14.6", SHA)


if __name__ == "__main__":
    unittest.main()
