import ipaddress
from datetime import datetime, timezone

from flask import current_app

from ..extensions import get_db, get_es
from . import redis_client
from .mongo import utcnow

SORT_FIELDS = {
    "date": "@timestamp",
    "timestamp": "@timestamp",
    "level": "log.level",
    "service": "service.name",
}
VALID_LEVELS = {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}


def parse_date(value, field_name):
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError(f"{field_name} must be an ISO-8601 date") from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.isoformat()


def build_search_query(q=None, level=None, service=None, date_from=None, date_to=None):
    must = []
    filters = []

    if q:
        text = str(q).strip()
        try:
            ipaddress.ip_address(text)
        except ValueError:
            must.append(
                {
                    "multi_match": {
                        "query": text,
                        "fields": [
                            "message",
                            "user.name",
                            "service.name",
                            "event.action",
                        ],
                        "type": "best_fields",
                    }
                }
            )
        else:
            must.append({"term": {"source.ip": text}})

    if level:
        normalized = str(level).upper()
        if normalized not in VALID_LEVELS:
            raise ValueError(f"level must be one of: {', '.join(sorted(VALID_LEVELS))}")
        filters.append({"term": {"log.level": normalized}})

    if service:
        filters.append({"term": {"service.name": service}})

    start = parse_date(date_from, "date_from")
    end = parse_date(date_to, "date_to")
    if start or end:
        date_range = {}
        if start:
            date_range["gte"] = start
        if end:
            date_range["lte"] = end
        filters.append({"range": {"@timestamp": date_range}})

    if not must:
        must.append({"match_all": {}})

    return {"bool": {"must": must, "filter": filters}}


def serialize_hit(hit):
    source = hit.get("_source", {})
    return {
        "id": hit.get("_id"),
        "timestamp": source.get("@timestamp"),
        "level": (source.get("log") or {}).get("level"),
        "service": (source.get("service") or {}).get("name"),
        "message": source.get("message"),
        "source_ip": (source.get("source") or {}).get("ip"),
        "user": (source.get("user") or {}).get("name"),
        "event": source.get("event") or {},
        "file_id": source.get("file_id"),
        "tags": source.get("tags", []),
    }


def search_logs(q=None, level=None, service=None, date_from=None, date_to=None,
                page=1, per_page=50, sort="date", order="desc"):
    query = build_search_query(q, level, service, date_from, date_to)
    sort_field = SORT_FIELDS.get(str(sort).lower(), "@timestamp")
    sort_order = "asc" if str(order).lower() == "asc" else "desc"

    cache_params = {
        "q": q,
        "level": level,
        "service": service,
        "date_from": date_from,
        "date_to": date_to,
        "page": page,
        "per_page": per_page,
        "sort": sort,
        "order": order,
    }
    cache_key = redis_client.search_cache_key(cache_params)
    try:
        cached = redis_client.get_cached_search(cache_key)
    except Exception:
        cached = None
    if cached is not None:
        return cached["items"], int(cached["total"])

    response = get_es().search(
        index=current_app.config["ELASTIC_INDEX"],
        query=query,
        from_=(page - 1) * per_page,
        size=per_page,
        sort=[{sort_field: {"order": sort_order}}],
        track_total_hits=True,
    )
    hits = response.get("hits", {})
    total = hits.get("total", {})
    if isinstance(total, dict):
        total = total.get("value", 0)
    items = [serialize_hit(hit) for hit in hits.get("hits", [])]
    total = int(total or 0)

    try:
        redis_client.set_cached_search(
            cache_key,
            {"items": items, "total": total},
            current_app.config.get("SEARCH_CACHE_TTL", 60),
        )
    except Exception:
        pass
    return items, total


def get_log(log_id):
    response = get_es().search(
        index=current_app.config["ELASTIC_INDEX"],
        query={"ids": {"values": [log_id]}},
        size=1,
    )
    hits = response.get("hits", {}).get("hits", [])
    return serialize_hit(hits[0]) if hits else None


def export_logs(q=None, level=None, service=None, date_from=None, date_to=None,
                sort="date", order="desc"):
    query = build_search_query(q, level, service, date_from, date_to)
    sort_field = SORT_FIELDS.get(str(sort).lower(), "@timestamp")
    sort_order = "asc" if str(order).lower() == "asc" else "desc"
    limit = current_app.config["ELASTIC_EXPORT_LIMIT"]
    response = get_es().search(
        index=current_app.config["ELASTIC_INDEX"],
        query=query,
        size=limit,
        sort=[{sort_field: {"order": sort_order}}],
    )
    return [serialize_hit(hit) for hit in response.get("hits", {}).get("hits", [])]


def save_search_history(user_id, username, q, level, service, date_from, date_to):
    if not any([q, level, service, date_from, date_to]):
        return None
    document = {
        "user_id": user_id,
        "username": username,
        "query": q,
        "filters": {
            "level": level,
            "service": service,
            "date_from": date_from,
            "date_to": date_to,
        },
        "created_at": utcnow(),
    }
    get_db().search_history.insert_one(document)
    return document


def list_search_history(user_id, page, per_page):
    query = {"user_id": user_id}
    total = get_db().search_history.count_documents(query)
    cursor = (
        get_db()
        .search_history.find(query)
        .sort("created_at", -1)
        .skip((page - 1) * per_page)
        .limit(per_page)
    )
    items = []
    for item in cursor:
        items.append(
            {
                "id": str(item["_id"]),
                "query": item.get("query"),
                "filters": item.get("filters", {}),
                "created_at": item.get("created_at"),
            }
        )
    return items, total


def clear_search_history(user_id):
    result = get_db().search_history.delete_many({"user_id": user_id})
    return result.deleted_count


def get_stats():
    es = get_es()
    index = current_app.config["ELASTIC_INDEX"]
    error_index = current_app.config["ELASTIC_ERROR_INDEX"]

    total_logs = int(es.count(index=index, query={"match_all": {}}).get("count", 0))
    logs_today = int(
        es.count(
            index=index,
            query={"range": {"@timestamp": {"gte": "now/d", "lte": "now"}}},
        ).get("count", 0)
    )
    error_logs = int(
        es.count(
            index=index,
            query={"terms": {"log.level": ["ERROR", "CRITICAL"]}},
        ).get("count", 0)
    )
    parse_errors = int(
        es.count(index=error_index, query={"match_all": {}}).get("count", 0)
    )
    uploaded_files = int(get_db().uploaded_files.count_documents({}))

    return {
        "total_logs": total_logs,
        "logs_today": logs_today,
        "error_logs": error_logs,
        "parse_errors": parse_errors,
        "uploaded_files": uploaded_files,
    }


def get_stats_timeseries():
    es = get_es()
    index = current_app.config["ELASTIC_INDEX"]
    response = es.search(
        index=index,
        body={
            "size": 0,
            "query": {"range": {"@timestamp": {"gte": "now-30d", "lte": "now"}}},
            "aggs": {
                "logs_over_time": {
                    "date_histogram": {
                        "field": "@timestamp",
                        "calendar_interval": "day",
                        "time_zone": "UTC",
                        "min_doc_count": 0,
                        "extended_bounds": {"min": "now-30d", "max": "now"},
                    },
                    "aggs": {
                        "errors": {
                            "filter": {"terms": {"log.level": ["ERROR", "CRITICAL"]}}
                        }
                    },
                }
            },
        },
    )
    buckets = (
        response.get("aggregations", {})
        .get("logs_over_time", {})
        .get("buckets", [])
    )
    series = [
        {
            "date": bucket.get("key_as_string") or bucket.get("key"),
            "total": int(bucket.get("doc_count", 0)),
            "errors": int(bucket.get("errors", {}).get("doc_count", 0)),
        }
        for bucket in buckets
    ]
    return {"series": series}


SUSPICIOUS_ACTIONS = {"xss_attempt", "port_scan", "firewall_block", "ip_blocked"}
INTRUSION_ACTIONS = {"sql_injection", "xss_attempt", "port_scan", "firewall_block"}
ENTITY_LABELS = {
    "auth-service": "Authentication services",
    "file-server": "Sensitive files",
    "waf": "Web servers",
    "firewall": "Web servers",
    "ids": "Internal applications",
    "admin-console": "Internal applications",
}
ENTITY_ORDER = [
    "Web servers",
    "Databases",
    "Authentication services",
    "Sensitive files",
    "Internal applications",
]
CLASSIFICATION_LABELS = {
    "brute_force": "Brute-force attacks",
    "sql_injection": "SQL injection attempts",
    "unauthorized_access": "Unauthorized access",
    "port_scanning": "Port scanning",
    "suspicious_auth": "Suspicious authentication",
}
ALERT_TITLES = {
    "sql_injection": "SQL injection attempt",
    "xss_attempt": "Suspicious payload detected",
    "port_scan": "Port scan detected",
    "firewall_block": "Blocked inbound connection",
    "ip_blocked": "IP blocked after repeated failures",
    "file_access": "Unusual access to a sensitive resource",
    "login": "Repeated unsuccessful authentication",
}


def _agg_count(bucket, name):
    return int(bucket.get(name, {}).get("doc_count", 0))


def _first_term(bucket):
    if not bucket:
        return ""
    buckets = bucket.get("buckets", [])
    return str(buckets[0].get("key", "")) if buckets else ""


def _severity_for(action, level, outcome, count=1):
    if level == "CRITICAL" or action == "sql_injection":
        return "critical"
    if level == "ERROR" or action in {"port_scan", "firewall_block", "ip_blocked"}:
        return "high"
    if outcome == "failure" or action in SUSPICIOUS_ACTIONS:
        return "medium" if count < 5 else "high"
    return "normal"


def _alert_severity(source, count):
    action = str(source.get("event", {}).get("action", ""))
    level = str(source.get("log", {}).get("level", ""))
    severity = _severity_for(action, level, source.get("event", {}).get("outcome", ""), count)
    return severity if severity in {"critical", "high", "medium"} else "low"


def get_security_overview():
    cache_key = redis_client.stats_cache_key("security-overview")
    try:
        cached = redis_client.get_cached_stats(cache_key)
    except Exception:
        cached = None
    if cached:
        return cached

    suspicious_query = {
        "bool": {
            "should": [
                {"terms": {"log.level": ["ERROR", "WARNING", "CRITICAL"]}},
                {"term": {"event.outcome": "failure"}},
                {"terms": {"event.action": sorted(SUSPICIOUS_ACTIONS | {"sql_injection"})}},
            ],
            "minimum_should_match": 1,
        }
    }
    alert_query = {
        "bool": {
            "should": [
                {"terms": {"log.level": ["ERROR", "CRITICAL"]}},
                {"terms": {"event.action": sorted(INTRUSION_ACTIONS | {"ip_blocked"})}},
                {
                    "bool": {
                        "must": [
                            {"term": {"event.action": "login"}},
                            {"term": {"event.outcome": "failure"}},
                        ]
                    }
                },
            ],
            "minimum_should_match": 1,
        }
    }
    body = {
        "size": 0,
        "query": {"range": {"@timestamp": {"gte": "now-30d", "lte": "now"}}},
        "aggs": {
            "map_points": {
                "filter": {"exists": {"field": "source.geo.location"}},
                "aggs": {
                    "ips": {
                        "terms": {"field": "source.ip", "size": 200},
                        "aggs": {
                            "location": {
                                "top_hits": {
                                    "size": 1,
                                    "_source": [
                                        "source.geo.location",
                                        "source.geo.country_name",
                                        "source.geo.country_iso_code",
                                        "event.action",
                                        "event.outcome",
                                        "event.dataset",
                                        "log.level",
                                    ],
                                }
                            },
                            "action": {"terms": {"field": "event.action", "size": 1}},
                            "level": {"terms": {"field": "log.level", "size": 1}},
                            "outcome": {"terms": {"field": "event.outcome", "size": 1}},
                        },
                    }
                },
            },
            "entities": {
                "filter": suspicious_query,
                "aggs": {"services": {"terms": {"field": "service.name", "size": 20}}},
            },
            "suspicious_ips": {
                "filter": suspicious_query,
                "aggs": {
                    "ips": {
                        "terms": {
                            "field": "source.ip",
                            "size": 10,
                            "order": {"failed_attempts": "desc"},
                        },
                        "aggs": {
                            "failed_attempts": {
                                "filter": {
                                    "bool": {
                                        "must": [
                                            {"term": {"event.action": "login"}},
                                            {"term": {"event.outcome": "failure"}},
                                        ]
                                    }
                                }
                            },
                            "country": {"terms": {"field": "source.geo.country_name", "size": 1}},
                            "action": {"terms": {"field": "event.action", "size": 1}},
                            "level": {"terms": {"field": "log.level", "size": 1}},
                        },
                    }
                },
            },
            "classification": {
                "filters": {
                    "filters": {
                        "brute_force": {
                            "bool": {
                                "must": [
                                    {"term": {"event.action": "login"}},
                                    {"term": {"event.outcome": "failure"}},
                                ]
                            }
                        },
                        "sql_injection": {"term": {"event.action": "sql_injection"}},
                        "unauthorized_access": {
                            "bool": {
                                "must": [
                                    {"term": {"event.action": "file_access"}},
                                    {"term": {"event.outcome": "failure"}},
                                ]
                            }
                        },
                        "port_scanning": {
                            "terms": {"event.action": ["port_scan", "firewall_block"]}
                        },
                        "suspicious_auth": {
                            "terms": {"event.action": ["ip_blocked", "xss_attempt"]}
                        },
                    }
                }
            },
            "timeline": {
                "date_histogram": {
                    "field": "@timestamp",
                    "calendar_interval": "day",
                    "time_zone": "UTC",
                    "min_doc_count": 0,
                    "extended_bounds": {"min": "now-30d", "max": "now"},
                },
                "aggs": {
                    "successful_auth": {
                        "filter": {
                            "bool": {
                                "must": [
                                    {"term": {"event.action": "login"}},
                                    {"term": {"event.outcome": "success"}},
                                ]
                            }
                        }
                    },
                    "failed_auth": {
                        "filter": {
                            "bool": {
                                "must": [
                                    {"term": {"event.action": "login"}},
                                    {"term": {"event.outcome": "failure"}},
                                ]
                            }
                        }
                    },
                    "intrusion_attempts": {
                        "filter": {"terms": {"event.action": sorted(INTRUSION_ACTIONS)}}
                    },
                    "critical_alerts": {"filter": {"term": {"log.level": "CRITICAL"}}},
                },
            },
            "alerts": {
                "filter": alert_query,
                "aggs": {
                    "latest": {
                        "top_hits": {
                            "size": 10,
                            "sort": [{"@timestamp": {"order": "desc"}}],
                            "_source": [
                                "@timestamp",
                                "source.ip",
                                "source.geo.country_name",
                                "event.action",
                                "event.outcome",
                                "event.dataset",
                                "log.level",
                                "service.name",
                                "user.name",
                                "message",
                            ],
                        }
                    }
                },
            },
        },
    }

    response = get_es().search(index=current_app.config["ELASTIC_INDEX"], body=body)
    aggregations = response.get("aggregations", {})

    map_points = []
    for bucket in aggregations.get("map_points", {}).get("ips", {}).get("buckets", []):
        hits = bucket.get("location", {}).get("hits", {}).get("hits", [])
        if not hits:
            continue
        source = hits[0].get("_source", {})
        location = source.get("source", {}).get("geo", {}).get("location", {})
        if not isinstance(location, dict) or "lat" not in location or "lon" not in location:
            continue
        geo = source.get("source", {}).get("geo", {})
        event = source.get("event", {})
        action = _first_term(bucket.get("action")) or str(event.get("action", ""))
        level = _first_term(bucket.get("level")) or str(source.get("log", {}).get("level", ""))
        outcome = _first_term(bucket.get("outcome")) or str(event.get("outcome", ""))
        attempts = int(bucket.get("doc_count", 0))
        map_points.append(
            {
                "lat": float(location["lat"]),
                "lon": float(location["lon"]),
                "ip": str(bucket.get("key", "")),
                "country": str(geo.get("country_name", "")),
                "action": action,
                "dataset": str(event.get("dataset", "")),
                "severity": _severity_for(action, level, outcome, attempts),
                "attempts": attempts,
            }
        )
    map_points.sort(key=lambda item: item["attempts"], reverse=True)

    entity_counts = {label: 0 for label in ENTITY_ORDER}
    for bucket in aggregations.get("entities", {}).get("services", {}).get("buckets", []):
        label = ENTITY_LABELS.get(str(bucket.get("key", "")), "Internal applications")
        entity_counts[label] += int(bucket.get("doc_count", 0))
    entities = [{"name": name, "count": count} for name, count in entity_counts.items()]

    suspicious_ips = []
    for bucket in aggregations.get("suspicious_ips", {}).get("ips", {}).get("buckets", []):
        failed = _agg_count(bucket, "failed_attempts")
        action = _first_term(bucket.get("action"))
        level = _first_term(bucket.get("level"))
        suspicious_ips.append(
            {
                "ip": str(bucket.get("key", "")),
                "failed_attempts": failed,
                "country": _first_term(bucket.get("country")),
                "severity": _severity_for(action, level, "failure", failed or 1),
            }
        )
    suspicious_ips.sort(key=lambda item: item["failed_attempts"], reverse=True)

    classification_buckets = aggregations.get("classification", {}).get("buckets", {})
    classification = [
        {
            "name": label,
            "count": int(classification_buckets.get(key, {}).get("doc_count", 0)),
        }
        for key, label in CLASSIFICATION_LABELS.items()
    ]

    timeline = []
    for bucket in aggregations.get("timeline", {}).get("buckets", []):
        timeline.append(
            {
                "date": bucket.get("key_as_string") or bucket.get("key"),
                "successful_auth": _agg_count(bucket, "successful_auth"),
                "failed_auth": _agg_count(bucket, "failed_auth"),
                "intrusion_attempts": _agg_count(bucket, "intrusion_attempts"),
                "critical_alerts": _agg_count(bucket, "critical_alerts"),
            }
        )

    alerts = []
    for hit in aggregations.get("alerts", {}).get("latest", {}).get("hits", {}).get("hits", []):
        source = hit.get("_source", {})
        action = str(source.get("event", {}).get("action", ""))
        alerts.append(
            {
                "timestamp": source.get("@timestamp"),
                "severity": _alert_severity(source, 1),
                "title": ALERT_TITLES.get(action, action.replace("_", " ").title() or "Security event"),
                "ip": str(source.get("source", {}).get("ip", "")),
                "country": str(source.get("source", {}).get("geo", {}).get("country_name", "")),
                "action": action,
                "dataset": str(source.get("event", {}).get("dataset", "")),
                "message": str(source.get("message", "")),
            }
        )

    result = {
        "map": map_points,
        "entities": entities,
        "suspicious_ips": suspicious_ips,
        "classification": classification,
        "timeline": timeline,
        "alerts": alerts,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        redis_client.set_cached_stats(
            cache_key,
            result,
            current_app.config["STATS_CACHE_TTL"],
        )
    except Exception:
        pass
    return result
