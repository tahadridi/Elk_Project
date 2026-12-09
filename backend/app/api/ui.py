from flask import Blueprint, current_app, jsonify, redirect, send_from_directory, url_for

bp = Blueprint("ui", __name__)

PAGES = {
    "dashboard": "dashboard",
    "security": "security",
    "upload": "upload",
    "search": "search",
    "history": "history",
    "kibana": "kibana",
    "login": "login",
}


def _dashboard_url(base_url: str) -> str:
    return f"{base_url.rstrip('/')}/app/dashboards#/view/security-overview?embed=true"


def _serve(page: str):
    return send_from_directory(current_app.config["FRONTEND_DIR"], f"pages/{page}/index.html")


@bp.get("/")
def index():
    return _serve("dashboard")


@bp.get("/ui")
def ui_redirect():
    return redirect(url_for("ui.index"))


@bp.get("/api/v1/ui/config")
def ui_config():
    kibana_url = current_app.config["KIBANA_PUBLIC_URL"]
    return jsonify(
        {
            "kibana_url": kibana_url,
            "kibana_dashboard_url": _dashboard_url(kibana_url),
            "max_upload_mb": current_app.config["MAX_UPLOAD_MB"],
            "allowed_extensions": ",".join(sorted(current_app.config["ALLOWED_EXTENSIONS"])),
            "asset_version": current_app.config["ASSET_VERSION"],
        }
    )


@bp.get("/login")
def login():
    return _serve(PAGES["login"])


@bp.get("/dashboard")
def dashboard():
    return _serve(PAGES["dashboard"])


@bp.get("/security")
def security():
    return _serve(PAGES["security"])


@bp.get("/upload")
def upload():
    return _serve(PAGES["upload"])


@bp.get("/search")
def search():
    return _serve(PAGES["search"])


@bp.get("/history")
def history():
    return _serve(PAGES["history"])


@bp.get("/kibana")
def kibana():
    return _serve(PAGES["kibana"])


@bp.get("/admin")
@bp.get("/admin/<tab>")
def admin(tab=None):
    return _serve("admin")
