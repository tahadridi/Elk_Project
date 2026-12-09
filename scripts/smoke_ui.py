import json
import os
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get("SMOKE_BASE_URL", "http://localhost:8000")
CAPTURES = Path("docs/livrables/sprint-4/captures")
USERNAME = "admin"
PASSWORD = "ChangeMe-Admin-123!"


def shot(page, name):
    CAPTURES.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(CAPTURES / name), full_page=True)


def main():
    results = {}
    console_errors = []
    errors_enabled = {"value": True}

    with sync_playwright() as playwright:
        chrome_path = os.environ.get("SMOKE_CHROME_PATH")
        browser = playwright.chromium.launch(
            headless=True,
            executable_path=chrome_path if chrome_path else None,
        )
        context = browser.new_context(viewport={"width": 1920, "height": 1080})
        page = context.new_page()
        page.on(
            "console",
            lambda message: console_errors.append(message.text)
            if message.type == "error" and errors_enabled["value"]
            else None,
        )
        page.on(
            "pageerror",
            lambda error: console_errors.append(str(error)) if errors_enabled["value"] else None,
        )

        page.goto(BASE_URL, wait_until="networkidle")
        page.fill("#login-username", USERNAME)
        page.fill("#login-password", PASSWORD)
        page.click("#login-submit")
        page.wait_for_selector("#app-view:not([hidden])", timeout=30000)
        page.wait_for_selector(".stat-card", timeout=30000)
        results["login"] = True
        results["kpi_cards"] = page.locator(".stat-card").count()
        results["chart_canvas"] = page.locator("#logs-chart").count() == 1
        results["chart_instance"] = page.evaluate(
            "() => Boolean(window.Chart && window.Chart.getChart(document.getElementById('logs-chart')))"
        )
        results["recent_logs_card"] = page.get_by_text("Derniers logs").count() > 0
        results["page_header"] = page.locator("#page-title").count() == 1
        results["breadcrumb_removed"] = page.locator("#breadcrumb").count() == 0
        results["footer"] = page.locator(".app-footer").count() == 1
        shot(page, "dashboard-desktop.png")

        page.click('a[data-route="security"]')
        page.wait_for_selector("#security-map", timeout=30000)
        page.wait_for_selector("#security-timeline-chart", timeout=30000)
        results["security_page"] = True
        results["security_map"] = page.locator(".leaflet-container").count() == 1
        results["security_charts"] = page.locator("#security-content canvas").count() == 4
        results["security_alerts"] = page.locator("#security-alerts-body").count() == 1
        shot(page, "security-overview-desktop.png")

        page.click('a[data-route="upload"]')
        page.wait_for_selector("#upload-file", timeout=15000)
        upload_path = Path(tempfile.gettempdir()) / f"smoke-ui-{int(time.time())}.csv"
        upload_path.write_text(
            "timestamp,level,service,event_action,event_outcome,source_ip,user_name,message\n"
            "2026-11-19T12:00:00Z,INFO,auth-service,login,success,192.0.2.10,smoke,UI smoke upload\n"
            "2026-11-19T12:00:01Z,ERROR,auth-service,login,failure,192.0.2.11,smoke,UI smoke failure\n",
            encoding="utf-8",
        )
        page.set_input_files("#upload-file", str(upload_path))
        page.click('button:has-text("Prévisualiser")')
        page.wait_for_selector("pre.preview", timeout=20000)
        results["upload_preview"] = "UI smoke upload" in page.inner_text("pre.preview")
        page.click('button:has-text("Lancer l\'import")')
        page.wait_for_selector(".progress", timeout=20000)
        page.wait_for_function(
            "() => document.body.innerText.includes('Import terminé')",
            timeout=45000,
        )
        results["upload_completed"] = True
        results["upload_table"] = page.locator("div.dt-container").count() >= 1
        shot(page, "upload-desktop.png")

        page.click('a[data-route="search"]')
        page.wait_for_selector("#search-query", timeout=15000)
        page.fill("#search-query", "login")
        page.get_by_role("button", name="Rechercher", exact=True).click()
        page.wait_for_selector("div.dt-container", timeout=30000)
        results["search_results"] = page.locator("div.dt-container tbody tr").count() > 0
        results["search_actions"] = page.get_by_role("button", name="Détails").count() > 0
        page.get_by_role("button", name="Détails").first.click()
        page.wait_for_selector(".modal-card", timeout=15000)
        results["detail_modal"] = True
        page.click(".modal-close")
        shot(page, "search-desktop.png")

        page.click('a[data-route="history"]')
        page.wait_for_selector("div.dt-container", timeout=20000)
        results["history_page"] = True
        shot(page, "history-desktop.png")

        errors_enabled["value"] = False
        page.click('a[data-route="kibana"]')
        page.wait_for_selector("iframe.kibana-frame", timeout=15000)
        page.wait_for_timeout(6000)
        results["kibana_iframe"] = True
        shot(page, "kibana-desktop.png")
        errors_enabled["value"] = True

        app_errors = list(console_errors)

        page.set_viewport_size({"width": 768, "height": 1024})
        page.goto(f"{BASE_URL}/dashboard", wait_until="domcontentloaded")
        page.wait_for_selector(".stat-card", timeout=20000)
        shot(page, "dashboard-tablet.png")

        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(f"{BASE_URL}/dashboard", wait_until="domcontentloaded")
        page.wait_for_selector(".stat-card", timeout=20000)
        shot(page, "dashboard-mobile.png")

        page.goto(f"{BASE_URL}/route-inexistante", wait_until="domcontentloaded")
        page.wait_for_selector("text=Page introuvable", timeout=15000)
        results["custom_404"] = True
        shot(page, "404-desktop.png")

        browser.close()

    results["console_errors"] = app_errors
    results["console_clean"] = len(app_errors) == 0
    (CAPTURES / "smoke-results.json").write_text(
        json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(json.dumps(results, indent=2, ensure_ascii=False))
    required = [
        "login",
        "chart_canvas",
        "chart_instance",
        "recent_logs_card",
        "security_page",
        "security_map",
        "security_charts",
        "security_alerts",
        "upload_preview",
        "upload_completed",
        "upload_table",
        "search_results",
        "search_actions",
        "detail_modal",
        "history_page",
        "kibana_iframe",
        "custom_404",
        "console_clean",
    ]
    failed = [key for key in required if not results.get(key)]
    if results.get("kpi_cards", 0) < 4:
        failed.append("kpi_cards")
    if failed:
        print(f"FAILED: {', '.join(failed)}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
