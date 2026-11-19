import logging
from datetime import datetime, timezone

from flask import current_app
from pymongo import ASCENDING, DESCENDING

from ..extensions import get_db, get_es
from . import redis_client
from .geoip_service import get_geoip_service

logger = logging.getLogger(__name__)

LIVE_EVENT_MAPPING = {
    "login_success": ("login", "success", "INFO", "auth-service"),
    "login_failed": ("login", "failure", "WARNING", "auth-service"),
    "login_blocked_ip": ("ip_blocked", "failure", "ERROR", "firewall"),
    "login_blocked_geoip_unavailable": ("login", "failure", "WARNING", "auth-service"),
    "login_blocked_country": ("login", "failure", "WARNING", "auth-service"),
    "ip_blocked": ("ip_blocked", "success", "ERROR", "firewall"),
    "ip_blocked_manually": ("ip_blocked", "success", "ERROR", "firewall"),
    "ip_unblocked_manually": ("ip_unblocked", "success", "INFO", "firewall"),
    "logout": ("logout", "success", "INFO", "auth-service"),
    "geo_policy_admin_lockout_warning": ("unauthorized_access", "failure", "ERROR", "admin-console"),
    "user_created": ("user_created", "success", "INFO", "admin-console"),
    "user_updated": ("user_updated", "success", "INFO", "admin-console"),
    "user_deactivated": ("user_deactivated", "success", "WARNING", "admin-console"),
    "settings_updated": ("settings_updated", "success", "INFO", "admin-console"),
}


def utcnow():
    return datetime.now(timezone.utc)


def ensure_indexes():
    db = get_db()
    db.users.create_index("username", unique=True)
    db.users.create_index("role")
    db.uploaded_files.create_index("file_id", unique=True)
    db.uploaded_files.create_index([("uploaded_at", DESCENDING)])
    db.search_history.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db.security_events.create_index([("created_at", DESCENDING)])
    db.security_events.create_index([("event_type", ASCENDING)])
    db.security_events.create_index([("username", ASCENDING)])


def default_settings():
    app = current_app
    return {
        "auth": {
            "max_failures": app.config["LOGIN_MAX_FAILURES"],
            "block_minutes": app.config["LOGIN_BLOCK_MINUTES"],
        },
        "geo": {
            "enabled": app.config["GEOIP_ENFORCEMENT_ENABLED"],
            "mode": "allowlist",
            "allowed_countries": list(app.config["DEFAULT_ALLOWED_COUNTRIES"]),
            "blocked_countries": [],
            "unknown_country": "deny",
            "allow_private_ips": app.config["ALLOW_PRIVATE_IPS"],
        },
        "uploads": {
            "max_size_mb": app.config["MAX_UPLOAD_MB"],
            "allowed_extensions": ["csv", "json", "txt"],
        },
        "search": {"page_size": 50},
    }


def seed_default_settings():
    db = get_db()
    for section, values in default_settings().items():
        db.settings.update_one(
            {"_id": section},
            {
                "$setOnInsert": {
                    **values,
                    "updated_by": "system",
                    "updated_at": utcnow(),
                }
            },
            upsert=True,
        )


def _live_event_index(timestamp):
    pattern = str(current_app.config.get("ELASTIC_INDEX", "logs-security-*"))
    if "*" not in pattern:
        return pattern
    prefix = pattern.split("*", 1)[0].rstrip("-") or "logs-security"
    return f"{prefix}-{timestamp.strftime('%Y.%m.%d')}"


def _build_live_event_document(document):
    event_type = str(document.get("event_type", "security_event"))
    action, outcome, level, service = LIVE_EVENT_MAPPING.get(
        event_type,
        ("security_event", "success", "INFO", "admin-console"),
    )
    timestamp = document.get("created_at") or utcnow()
    if isinstance(timestamp, str):
        timestamp = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)

    ip = document.get("ip")
    geo = {}
    if ip and not document.get("is_private"):
        try:
            geo = get_geoip_service().lookup(str(ip)) or {}
        except Exception:
            logger.warning("Unable to enrich live security event with GeoIP", exc_info=True)
    location = geo.get("location")
    country_iso = geo.get("country") or document.get("country")

    source = {
        "@timestamp": timestamp.isoformat().replace("+00:00", "Z"),
        "message": str(document.get("reason") or event_type.replace("_", " ").capitalize()),
        "tags": ["app.live"],
        "log": {"level": level},
        "service": {"name": service},
        "event": {"action": action, "outcome": outcome, "dataset": "app.live"},
        "user": {"name": str(document.get("username") or "")},
    }
    if ip:
        source["source"] = {"ip": str(ip)}
        if location and "lat" in location and "lon" in location:
            source["source"]["geo"] = {
                "country_name": geo.get("country_name"),
                "country_iso_code": country_iso,
                "city_name": geo.get("city_name"),
                "location": {"lat": float(location["lat"]), "lon": float(location["lon"])},
            }
        elif country_iso:
            source["source"]["geo"] = {
                "country_name": geo.get("country_name"),
                "country_iso_code": country_iso,
                "city_name": geo.get("city_name"),
            }
    return source


def _index_live_event(document):
    try:
        payload = _build_live_event_document(document)
        get_es().index(
            index=_live_event_index(datetime.fromisoformat(payload["@timestamp"].replace("Z", "+00:00"))),
            document=payload,
            refresh="wait_for",
        )
        redis_client.invalidate_stats_cache()
        redis_client.invalidate_search_cache()
    except Exception:
        logger.warning("Unable to index live security event", exc_info=True)


def record_security_event(event_type, **fields):
    try:
        document = {"event_type": event_type, "created_at": utcnow(), **fields}
        get_db().security_events.insert_one(document)
        _index_live_event(document)
        return document
    except Exception:
        logger.exception("Unable to record security event %s", event_type)
        return None
