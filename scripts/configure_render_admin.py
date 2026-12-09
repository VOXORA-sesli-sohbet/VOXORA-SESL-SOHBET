"""Configure existing VOXLIVE services without printing credentials."""
import base64
import json
import os
import subprocess
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

PROJECT = "voxlive-9be45"
PACKAGE = "com.voxlive.app.preview"
HOST = "voxlive-backend-bplr.onrender.com"
RENDER = "https://api.render.com/v1"
AUTH = f"https://identitytoolkit.googleapis.com/admin/v2/projects/{PROJECT}/config"


def request(url, token, method="GET", payload=None):
    headers = {"Accept": "application/json", "Authorization": f"Bearer {token}"}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(payload).encode()
    try:
        with urlopen(Request(url, data, headers, method=method), timeout=30) as response:
            body = response.read()
            return json.loads(body) if body else None
    except HTTPError as error:
        raise RuntimeError(f"{method} request failed with HTTP {error.code}") from None


def android_key():
    config = json.loads(base64.b64decode(os.environ["FIREBASE_GOOGLE_SERVICES_JSON_B64"], validate=True))
    if config["project_info"]["project_id"] != PROJECT:
        raise ValueError("Unexpected Firebase project")
    keys = {
        key["current_key"]
        for client in config["client"]
        if client["client_info"].get("android_client_info", {}).get("package_name") == PACKAGE
        for key in client.get("api_key", [])
    }
    if len(keys) != 1:
        raise ValueError("Firebase app configuration contains no unique API key")
    return keys.pop()


def configure_auth():
    try:
        token = subprocess.check_output(
            ["gcloud", "auth", "application-default", "print-access-token"],
            text=True, stderr=subprocess.DEVNULL,
        ).strip()
        config = request(AUTH, token)
        domains = config.get("authorizedDomains", [])
        if HOST not in domains:
            request(AUTH + "?" + urlencode({"updateMask": "authorizedDomains"}), token,
                    "PATCH", {"authorizedDomains": [*domains, HOST]})
            print("Render hostname added to Firebase Auth allowed domains.")
        else:
            print("Render hostname is authorized for Firebase Auth.")
        print("Firebase MFA state:", config.get("mfa", {}).get("state", "UNSPECIFIED"))
    except (RuntimeError, subprocess.CalledProcessError) as error:
        print(f"Firebase Auth domain could not be verified: {error.__class__.__name__}.")


def main():
    token = os.environ["RENDER_API_KEY"]
    if not token:
        raise ValueError("Render access is missing")
    key = android_key()
    rows = request(RENDER + "/services?limit=20&name=voxlive-backend", token)
    services = [
        row["service"] for row in rows
        if row.get("service", {}).get("serviceDetails", {}).get("url", "").rstrip("/") == "https://" + HOST
    ]
    if len(services) != 1:
        raise ValueError("Existing VOXLIVE service could not be verified")
    service = RENDER + "/services/" + quote(services[0]["id"], safe="")
    expected = {"ADMIN_WEB_API_KEY": key, "ADMIN_WEB_AUTH_DOMAIN": PROJECT + ".firebaseapp.com"}
    for name, value in expected.items():
        request(service + "/env-vars/" + name, token, "PUT", {"value": value})
    print("Firebase browser configuration saved on existing Render service.")
    try:
        entry = request(service + "/env-vars/VOXLIVE_OWNER_UID", token)
        print("Owner UID configured:", bool(entry.get("value") or entry.get("envVar", {}).get("value")))
    except RuntimeError as error:
        print(f"Owner UID could not be verified: {error}")
    request(service + "/deploys", token, "POST", {"clearCache": "do_not_clear"})
    print("Existing Render service deployment requested.")
    configure_auth()


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, ValueError, KeyError) as error:
        raise SystemExit(str(error)) from None
