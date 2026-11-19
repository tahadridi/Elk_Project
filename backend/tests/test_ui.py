def test_ui_index_serves_console(client):
    response = client.get("/")

    assert response.status_code == 200
    assert response.mimetype == "text/html"
    body = response.get_data(as_text=True)
    assert "Security Monitoring" in body
    assert "/static/ui/app.js" in body
    assert "/static/vendor/leaflet/leaflet.js" in body
    assert "#/security" in body
    assert "Kibana" in body
    assert "Content-Security-Policy" in response.headers
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["X-Content-Type-Options"] == "nosniff"


def test_ui_redirect(client):
    response = client.get("/ui")

    assert response.status_code == 302
    assert response.headers["Location"].endswith("/")


def test_ui_static_app_is_served(client):
    response = client.get("/static/ui/app.js")

    assert response.status_code == 200
    assert "renderCurrentRoute" in response.get_data(as_text=True)
