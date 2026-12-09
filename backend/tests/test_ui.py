def test_ui_index_serves_console(client):
    response = client.get("/")

    assert response.status_code == 200
    assert response.mimetype == "text/html"
    body = response.get_data(as_text=True)
    assert "Security Monitoring" in body
    assert "/static/pages/dashboard/index.js" in body
    assert "/static/pages/dashboard/styles.css" in body
    assert "/static/vendor/chartjs/chart.umd.min.js" in body
    assert "/static/vendor/leaflet/leaflet.js" in body
    assert "Content-Security-Policy" in response.headers
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["X-Content-Type-Options"] == "nosniff"


def test_ui_routes_serve_interface_documents(client):
    for path, marker in [
        ("/login", 'id="login-form"'),
        ("/security", "/static/pages/security/index.js"),
        ("/admin/users", "/static/pages/admin/index.js"),
    ]:
        response = client.get(path)
        assert response.status_code == 200
        assert response.mimetype == "text/html"
        assert marker in response.get_data(as_text=True)


def test_ui_config_endpoint(client):
    response = client.get("/api/v1/ui/config")

    assert response.status_code == 200
    payload = response.get_json()
    assert payload["kibana_url"]
    assert payload["kibana_dashboard_url"].endswith("embed=true")
    assert payload["max_upload_mb"] > 0
    assert "json" in payload["allowed_extensions"]


def test_ui_redirect(client):
    response = client.get("/ui")

    assert response.status_code == 302
    assert response.headers["Location"].endswith("/")


def test_ui_static_page_is_served(client):
    response = client.get("/static/pages/dashboard/index.js")

    body = response.get_data(as_text=True)
    assert response.status_code == 200
    assert "bootPage" in body
    assert "../../shared/shell.js" in body


def test_ui_shell_defines_navigation(client):
    response = client.get("/static/shared/shell.js")

    body = response.get_data(as_text=True)
    assert response.status_code == 200
    assert 'href: "/security"' in body
    assert 'href: "/admin/users"' in body
    assert "Kibana" in body


def test_ui_openapi_spec_is_served(client):
    response = client.get("/api/v1/openapi.yaml")

    assert response.status_code == 200
    assert "openapi:" in response.get_data(as_text=True)


def test_ui_custom_404(client):
    response = client.get("/route-inexistante")

    assert response.status_code == 404
    assert "Page introuvable" in response.get_data(as_text=True)
