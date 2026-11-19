from flask import Blueprint, current_app, jsonify
from flask_jwt_extended import jwt_required

from ..services.search_service import (
    get_security_overview,
    get_stats,
    get_stats_timeseries,
)
from ..utils.responses import error_response

bp = Blueprint("stats", __name__, url_prefix="/api/v1")


@bp.get("/stats")
@jwt_required()
def stats():
    try:
        return jsonify({"stats": get_stats()}), 200
    except Exception:
        current_app.logger.exception("Unable to compute stats")
        return error_response("STATS_UNAVAILABLE", "Unable to compute statistics", 503)


@bp.get("/stats/timeseries")
@jwt_required()
def stats_timeseries():
    try:
        return jsonify(get_stats_timeseries()), 200
    except Exception:
        current_app.logger.exception("Unable to compute stats timeseries")
        return error_response("STATS_UNAVAILABLE", "Unable to compute statistics", 503)


@bp.get("/stats/security-overview")
@jwt_required()
def stats_security_overview():
    try:
        return jsonify(get_security_overview()), 200
    except Exception:
        current_app.logger.exception("Unable to compute security overview")
        return error_response("STATS_UNAVAILABLE", "Unable to compute security overview", 503)
