import pytest

from app.services.redis_client import (
    get_cached_search,
    get_cached_stats,
    invalidate_search_cache,
    invalidate_stats_cache,
    search_cache_key,
    set_cached_search,
    set_cached_stats,
    stats_cache_key,
)
from app.services.search_service import build_search_query


def test_build_search_query_with_filters():
    query = build_search_query(
        q="login",
        level="warning",
        service="auth-service",
        date_from="2026-01-01T00:00:00Z",
        date_to="2026-01-02T00:00:00Z",
    )
    assert query["bool"]["must"]
    assert len(query["bool"]["filter"]) == 3


def test_build_search_query_rejects_invalid_level():
    with pytest.raises(ValueError):
        build_search_query(level="NOT_A_LEVEL")


def test_search_cache_roundtrip(app):
    with app.app_context():
        key = search_cache_key({"q": "login", "page": 1})
        assert get_cached_search(key) is None

        set_cached_search(key, {"items": [], "total": 0}, 60)
        assert get_cached_search(key) == {"items": [], "total": 0}

        invalidate_search_cache()
        assert get_cached_search(key) is None


def test_stats_cache_roundtrip(app):
    with app.app_context():
        key = stats_cache_key("test")
        assert get_cached_stats(key) is None

        set_cached_stats(key, {"map": []}, 60)
        assert get_cached_stats(key) == {"map": []}

        invalidate_stats_cache()
        assert get_cached_stats(key) is None


def test_security_overview(client, app, admin_headers):
    with app.app_context():
        invalidate_stats_cache()
    response = client.get("/api/v1/stats/security-overview", headers=admin_headers)
    assert response.status_code == 200
    payload = response.get_json()
    for key in ("map", "entities", "suspicious_ips", "classification", "timeline", "alerts"):
        assert isinstance(payload[key], list)


def test_search_and_stats(client, admin_headers):
    response = client.get("/api/v1/logs?q=login", headers=admin_headers)
    assert response.status_code == 200
    assert response.get_json()["total"] == 0

    response = client.get("/api/v1/stats", headers=admin_headers)
    assert response.status_code == 200
    assert "total_logs" in response.get_json()["stats"]
