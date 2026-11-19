import io
import os
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

import pytest

from app import create_app
from app.extensions import get_db, get_es, get_redis
from app.services.auth_service import create_user
from app.services.policy_service import update_section

pytestmark = [
    pytest.mark.integration,
    pytest.mark.skipif(
        os.getenv("RUN_INTEGRATION_TESTS") != "1",
        reason="Set RUN_INTEGRATION_TESTS=1 to run live-stack integration tests",
    ),
]


def _test_redis_url():
    url = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    base, _, _ = url.rpartition("/")
    return f"{base}/15"


def test_upload_to_elasticsearch_status():
    run_id = uuid.uuid4().hex[:10]
    db_name = f"security_monitoring_test_{run_id}"
    username = f"itest_{run_id}"
    password = "IntegrationPass123!"
    marker = f"itest-{run_id}"
    file_id = None
    stored_name = None

    app = create_app(
        {
            "TESTING": True,
            "SEED_DEFAULTS": True,
            "MONGO_DB": db_name,
            "REDIS_URL": _test_redis_url(),
            "UPLOAD_DIR": "/data/input",
            "SEARCH_CACHE_TTL": 1,
            "JWT_SECRET_KEY": "integration-test-secret-with-at-least-32-bytes",
            "SECRET_KEY": "integration-test-flask-secret-with-32-bytes",
        }
    )
    client = app.test_client()

    try:
        with app.app_context():
            get_redis().flushdb()
            create_user(username, password, "admin", created_by="integration-test")
            update_section(
                "geo",
                {
                    "enabled": False,
                    "mode": "allowlist",
                    "allowed_countries": ["TN"],
                    "blocked_countries": [],
                    "unknown_country": "deny",
                    "allow_private_ips": True,
                },
                updated_by="integration-test",
            )

        response = client.post(
            "/api/v1/auth/login",
            json={"username": username, "password": password},
        )
        assert response.status_code == 200, response.get_json()
        headers = {"Authorization": f"Bearer {response.get_json()['access_token']}"}

        timestamp = datetime.now(timezone.utc).isoformat()
        csv_content = (
            "timestamp,level,service,event_action,event_outcome,source_ip,user_name,message\n"
            f"{timestamp},INFO,integration,login,success,196.203.0.1,tester,{marker}\n"
        ).encode()

        response = client.post(
            "/api/v1/files/upload",
            headers=headers,
            data={"file": (io.BytesIO(csv_content), f"{marker}.csv")},
            content_type="multipart/form-data",
        )
        assert response.status_code == 202, response.get_json()
        upload = response.get_json()["data"]
        file_id = upload["file_id"]
        stored_name = upload["stored_name"]
        assert upload["status"] == "queued"

        deadline = time.time() + 90
        detail = None
        while time.time() < deadline:
            response = client.get(
                f"/api/v1/files/{file_id}?refresh=true", headers=headers
            )
            assert response.status_code == 200, response.get_json()
            detail = response.get_json()["data"]
            if detail["status"] == "completed" and detail["log_count"] >= 1:
                break
            time.sleep(2)

        assert detail is not None
        assert detail["status"] == "completed", detail
        assert detail["log_count"] >= 1, detail

        response = client.get(f"/api/v1/logs?q={marker}", headers=headers)
        assert response.status_code == 200, response.get_json()
        payload = response.get_json()
        assert payload["total"] >= 1
        assert marker in str(payload["items"])
    finally:
        with app.app_context():
            if file_id:
                try:
                    get_es().delete_by_query(
                        index=app.config["ELASTIC_INDEX"],
                        query={"term": {"file_id": file_id}},
                        conflicts="proceed",
                        refresh=True,
                    )
                except Exception:
                    pass
            if stored_name:
                Path(app.config["UPLOAD_DIR"], stored_name).unlink(missing_ok=True)
            get_redis().flushdb()
            get_db().client.drop_database(db_name)
            get_db().client.close()
            try:
                get_es().close()
            except Exception:
                pass
