from flask import Blueprint, current_app, redirect, render_template, url_for

bp = Blueprint("ui", __name__)


def _dashboard_url(base_url: str) -> str:
    return f"{base_url.rstrip('/')}/app/dashboards#/view/security-overview?embed=true"


@bp.get("/")
def index():
    kibana_url = current_app.config["KIBANA_PUBLIC_URL"]
    return render_template(
        "index.html",
        kibana_url=kibana_url,
        kibana_dashboard_url=_dashboard_url(kibana_url),
        max_upload_mb=current_app.config["MAX_UPLOAD_MB"],
        allowed_extensions=",".join(sorted(current_app.config["ALLOWED_EXTENSIONS"])),
        asset_version=current_app.config["ASSET_VERSION"],
    )


@bp.get("/ui")
def ui_redirect():
    return redirect(url_for("ui.index"))
