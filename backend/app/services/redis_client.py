import hashlib
import json
from datetime import datetime, timezone

from ..extensions import get_redis

SEARCH_CACHE_PREFIX = "cache:search:"
STATS_CACHE_PREFIX = "cache:stats:"
UPLOAD_QUEUE_KEY = "uploads:queue"
REVOKED_TOKEN_PREFIX = "auth:revoked:"


def _key(kind, ip):
    return f"auth:{kind}:{ip}"


def is_blocked(ip):
    return bool(get_redis().exists(_key("block", ip)))


def block_ttl(ip):
    return max(int(get_redis().ttl(_key("block", ip)) or 0), 0)


def failure_count(ip):
    return int(get_redis().get(_key("fail", ip)) or 0)


def record_failure(ip, max_failures, block_minutes):
    client = get_redis()
    failure_key = _key("fail", ip)
    ttl_seconds = max(int(block_minutes), 1) * 60
    pipe = client.pipeline()
    pipe.incr(failure_key)
    pipe.expire(failure_key, ttl_seconds)
    count = int(pipe.execute()[0])

    blocked = count >= max(int(max_failures), 1)
    if blocked:
        client.setex(_key("block", ip), ttl_seconds, "1")
    return count, blocked


def reset_failures(ip):
    get_redis().delete(_key("fail", ip))


def block_ip(ip, minutes):
    get_redis().setex(_key("block", ip), max(int(minutes), 1) * 60, "1")


def unblock_ip(ip):
    get_redis().delete(_key("block", ip), _key("fail", ip))


def list_blocked_ips():
    client = get_redis()
    keys = client.scan_iter(match="auth:block:*")
    results = []
    for key in keys:
        ip = key.split("auth:block:", 1)[1]
        results.append({"ip": ip, "ttl_seconds": max(int(client.ttl(key) or 0), 0)})
    return sorted(results, key=lambda item: item["ip"])


def search_cache_key(params):
    payload = json.dumps(params, sort_keys=True, default=str)
    return f"{SEARCH_CACHE_PREFIX}{hashlib.sha256(payload.encode()).hexdigest()}"


def get_cached_search(key):
    raw = get_redis().get(key)
    if raw is None:
        return None
    try:
        return json.loads(raw)
    except (TypeError, ValueError):
        return None


def set_cached_search(key, value, ttl_seconds):
    get_redis().setex(key, max(int(ttl_seconds), 1), json.dumps(value, default=str))


def invalidate_search_cache():
    client = get_redis()
    keys = list(client.scan_iter(match=f"{SEARCH_CACHE_PREFIX}*"))
    if keys:
        client.delete(*keys)


def stats_cache_key(name):
    return f"{STATS_CACHE_PREFIX}{name}"


def get_cached_stats(key):
    raw = get_redis().get(key)
    if raw is None:
        return None
    try:
        return json.loads(raw)
    except (TypeError, ValueError):
        return None


def set_cached_stats(key, value, ttl_seconds):
    get_redis().setex(key, max(int(ttl_seconds), 1), json.dumps(value, default=str))


def invalidate_stats_cache():
    client = get_redis()
    keys = list(client.scan_iter(match=f"{STATS_CACHE_PREFIX}*"))
    if keys:
        client.delete(*keys)


def revoke_token(jti, expires_at):
    if not jti:
        return
    try:
        expires_at = int(expires_at)
    except (TypeError, ValueError):
        expires_at = 0
    ttl = max(expires_at - int(datetime.now(timezone.utc).timestamp()), 1)
    get_redis().setex(f"{REVOKED_TOKEN_PREFIX}{jti}", ttl, "1")


def is_token_revoked(jti):
    return bool(jti and get_redis().exists(f"{REVOKED_TOKEN_PREFIX}{jti}"))


def enqueue_upload(file_id):
    get_redis().rpush(UPLOAD_QUEUE_KEY, file_id)


def remove_from_upload_queue(file_id):
    get_redis().lrem(UPLOAD_QUEUE_KEY, 0, file_id)


def list_upload_queue():
    values = get_redis().lrange(UPLOAD_QUEUE_KEY, 0, -1)
    return [value.decode() if isinstance(value, bytes) else value for value in values]
