#!/usr/bin/env python3
"""Dependency-free health/status page for ft_transcendence.

The container probes every dependency on the internal Compose network (HTTP,
TCP, or backup freshness) and serves two things on port 8080:

  GET /            human-readable status page (auto-refreshing)
  GET /api/status  the same data as JSON, for scripts and CI checks
  GET /healthz     200 while the HTTP server itself is alive

Only the Python standard library is used, so the image needs no packages and
no build step. Probe definitions live in targets.json next to this file and are
baked into the image; edit that file and rebuild to change what is checked.
"""

import html
import json
import os
import socket
import ssl
import threading
import time
import urllib.error
import urllib.request
from collections import deque
from concurrent.futures import ThreadPoolExecutor, as_completed
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

CONFIG_PATH = os.environ.get("STATUS_CONFIG", "/app/targets.json")
PORT = int(os.environ.get("STATUS_PORT", "8080"))

UP, WARN, DOWN = "up", "warn", "down"
STATE_LOCK = threading.Lock()
STATE = {
    "title": "status",
    "generated_at": None,
    "refresh_seconds": 15,
    "overall": "unknown",
    "checks": [],
}


def load_config():
    with open(CONFIG_PATH, encoding="utf-8") as handle:
        config = json.load(handle)
    config.setdefault("title", "status")
    config.setdefault("refresh_seconds", 15)
    config.setdefault("timeout_seconds", 3)
    config.setdefault("history_size", 240)

    flat = []
    for group in config.get("groups", []):
        group_name = group.get("name", "Other")
        for check in group.get("checks", []):
            entry = dict(check)
            entry["group"] = group_name
            flat.append(entry)
    config["checks"] = flat
    return config


def human_age(seconds):
    seconds = int(max(seconds, 0))
    if seconds < 90:
        return f"{seconds}s"
    minutes = seconds // 60
    if minutes < 90:
        return f"{minutes}m"
    hours = minutes // 60
    if hours < 48:
        return f"{hours}h"
    return f"{hours // 24}d"


def _connection_error(exc, host, timeout):
    """Turn low-level socket errors into something an operator can act on."""
    reason = getattr(exc, "reason", exc)
    if isinstance(reason, socket.gaierror):
        return f"cannot resolve {host} (container down?)"
    if isinstance(reason, (socket.timeout, TimeoutError)):
        return f"no response from {host} within {timeout}s"
    text = str(reason)
    if "Connection refused" in text:
        return f"connection refused by {host}"
    return text or exc.__class__.__name__


def _http_probe(check, timeout):
    url = check["url"]
    request = urllib.request.Request(
        url,
        method=check.get("method", "GET"),
        headers={"User-Agent": "ft-transcendence-status-page"},
    )
    context = None
    if url.startswith("https://") and check.get("insecure_tls"):
        # The gateway uses a local self-signed certificate; the probe only
        # needs reachability, not certificate validation.
        context = ssl._create_unverified_context()
    try:
        with urllib.request.urlopen(request, timeout=timeout, context=context) as response:
            body = response.read(65536).decode("utf-8", "replace")
            status = response.status
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"HTTP {exc.code} from {url}") from exc
    except (urllib.error.URLError, OSError) as exc:
        host = check.get("host") or urlsplit(url).hostname or url
        raise RuntimeError(_connection_error(exc, host, timeout)) from exc
    expected = check.get("expect_status", 200)
    if status != expected:
        raise RuntimeError(f"HTTP {status} (expected {expected})")
    for needle in check.get("body_contains", []):
        if needle not in body:
            raise RuntimeError(f'response does not contain {needle}')
    return f"HTTP {status}"


def _tcp_probe(check, timeout):
    host = check["host"]
    try:
        with socket.create_connection((host, int(check["port"])), timeout=timeout):
            return f"TCP {check['port']} open"
    except (socket.gaierror, OSError, TimeoutError) as exc:
        raise RuntimeError(_connection_error(exc, host, timeout)) from exc


def _file_age_probe(check, timeout):
    path = check["path"]
    if not os.path.exists(path):
        raise RuntimeError(f"no record at {path}")
    age = time.time() - os.path.getmtime(path)
    warn_after = float(check.get("max_age_seconds", 86400))
    fail_after = float(check.get("fail_age_seconds", warn_after * 2))
    if age >= fail_after:
        return DOWN, f"last success {human_age(age)} ago"
    if age >= warn_after:
        return WARN, f"last success {human_age(age)} ago"
    return UP, f"last success {human_age(age)} ago"


def probe(check, timeout):
    """Return (status, detail, latency_ms). Never raises."""
    started = time.monotonic()
    kind = check.get("type", "http")
    try:
        if kind == "http":
            status, detail = UP, _http_probe(check, timeout)
        elif kind == "tcp":
            status, detail = UP, _tcp_probe(check, timeout)
        elif kind == "file_age":
            status, detail = _file_age_probe(check, timeout)
        else:
            status, detail = DOWN, f"unsupported probe type {kind!r}"
    except Exception as exc:  # noqa: BLE001 - every failure is reported, not raised
        status = DOWN
        detail = str(exc).strip() or exc.__class__.__name__
    latency = round((time.monotonic() - started) * 1000)
    return status, detail[:240], latency


def overall_of(checks):
    statuses = [check["status"] for check in checks]
    if not statuses:
        return "unknown"
    if all(status == UP for status in statuses):
        return "operational"
    if all(status == DOWN for status in statuses):
        return "outage"
    return "degraded"


def refresh_loop(config):
    history = {check["name"]: deque(maxlen=int(config["history_size"])) for check in config["checks"]}
    timeout = float(config["timeout_seconds"])
    # Results persist between cycles, so a slow probe never blanks the page:
    # each check is published as soon as it completes.
    results = {}
    # Probes run in parallel: one slow or unreachable dependency must not delay
    # the others (DNS lookups alone can take seconds when a container is gone).
    workers = max(1, min(8, len(config["checks"])))
    while True:
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = {pool.submit(probe, check, timeout): check for check in config["checks"]}
            for future in as_completed(futures):
                check = futures[future]
                status, detail, latency = future.result()
                samples = history[check["name"]]
                samples.append(status != DOWN)
                up = sum(1 for sample in samples if sample)
                results[check["name"]] = {
                    "name": check["name"],
                    "group": check["group"],
                    "description": check.get("description", ""),
                    "status": status,
                    "detail": detail,
                    "latency_ms": latency,
                    "uptime_percent": round(100.0 * up / len(samples), 2),
                }
                ordered = [results[item["name"]] for item in config["checks"] if item["name"] in results]
                with STATE_LOCK:
                    STATE.update(
                        {
                            "title": config["title"],
                            "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                            "refresh_seconds": int(config["refresh_seconds"]),
                            "overall": overall_of(ordered) if len(ordered) == len(config["checks"]) else "checking",
                            "checks": ordered,
                        }
                    )
        time.sleep(int(config["refresh_seconds"]))


PAGE_STYLE = """
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; padding: 32px 20px; background: #0d1117; color: #e6edf3;
       font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
main { max-width: 960px; margin: 0 auto; }
h1 { font-size: 22px; margin: 0 0 4px; }
.sub { color: #8b949e; font-size: 13px; margin-bottom: 20px; }
.banner { border-radius: 8px; padding: 16px 18px; margin-bottom: 24px;
          border: 1px solid #30363d; background: #161b22; }
.banner strong { font-size: 18px; }
.dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%;
       margin-right: 8px; vertical-align: middle; }
.ok .dot { background: #3fb950; } .ok strong { color: #3fb950; }
.warn .dot { background: #d29922; } .warn strong { color: #d29922; }
.bad .dot { background: #f85149; } .bad strong { color: #f85149; }
h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .08em;
     color: #8b949e; margin: 28px 0 8px; font-weight: 600; }
table { width: 100%; border-collapse: collapse; background: #161b22;
        border: 1px solid #30363d; border-radius: 8px; overflow: hidden; }
th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #21262d;
         font-size: 14px; vertical-align: top; }
tr:last-child td { border-bottom: none; }
th { color: #8b949e; font-weight: 500; font-size: 12px; text-transform: uppercase; }
td.state { white-space: nowrap; font-weight: 600; }
td.state.up { color: #3fb950; } td.state.warn { color: #d29922; } td.state.down { color: #f85149; }
td.meta { color: #8b949e; font-size: 13px; }
.desc { color: #8b949e; font-size: 12px; }
footer { color: #8b949e; font-size: 12px; margin-top: 28px; }
a { color: #58a6ff; }
"""


def render_page(snapshot):
    overall = snapshot["overall"]
    css = {"operational": "ok", "degraded": "warn", "outage": "bad"}.get(overall, "warn")
    label = {"operational": "All systems operational", "degraded": "Degraded performance",
             "outage": "Major outage", "unknown": "Status unknown",
             "checking": "Checking dependencies..."}.get(overall, overall)

    groups = []
    for check in snapshot["checks"]:
        if not groups or groups[-1][0] != check["group"]:
            groups.append((check["group"], []))
        groups[-1][1].append(check)

    sections = []
    for name, checks in groups:
        rows = []
        for check in checks:
            rows.append(
                "<tr>"
                f'<td><div>{html.escape(check["name"])}</div>'
                f'<div class="desc">{html.escape(check["description"])}</div></td>'
                f'<td class="state {check["status"]}">{check["status"].upper()}</td>'
                f'<td class="meta">{html.escape(check["detail"])}</td>'
                f'<td class="meta">{check["latency_ms"]} ms</td>'
                f'<td class="meta">{check["uptime_percent"]:.2f}%</td>'
                "</tr>"
            )
        sections.append(
            f"<h2>{html.escape(name)}</h2><table><thead><tr>"
            "<th>Component</th><th>Status</th><th>Detail</th><th>Latency</th><th>Uptime (since start)</th>"
            "</tr></thead><tbody>" + "".join(rows) + "</tbody></table>"
        )

    generated = snapshot["generated_at"] or "starting"
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="{snapshot["refresh_seconds"]}">
<title>{html.escape(snapshot["title"])}</title><style>{PAGE_STYLE}</style></head>
<body><main>
<h1>{html.escape(snapshot["title"])}</h1>
<div class="sub">Live health of every runtime dependency. Auto-refresh every
{snapshot["refresh_seconds"]}s &middot; last check {html.escape(generated)} &middot;
<a href="api/status">JSON</a> &middot; <a href="/grafana/">Grafana</a></div>
<div class="banner {css}"><span class="dot"></span><strong>{html.escape(label)}</strong></div>
{''.join(sections)}
<footer>Served by the status_page container on the internal network and published
only through the TLS gateway at <code>/status/</code>. Prometheus and the exporters
have no public route.</footer>
</main></body></html>"""


class Handler(BaseHTTPRequestHandler):
    server_version = "status-page"
    sys_version = ""

    def _send(self, code, body, content_type):
        payload = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):  # noqa: N802 - BaseHTTPRequestHandler API
        path = self.path.split("?", 1)[0].rstrip("/") or "/"
        with STATE_LOCK:
            snapshot = json.loads(json.dumps(STATE))

        if path == "/healthz":
            self._send(200, json.dumps({"status": "ok"}), "application/json")
        elif path == "/api/status":
            self._send(200, json.dumps(snapshot, indent=2), "application/json")
        elif path == "/":
            self._send(200, render_page(snapshot), "text/html; charset=utf-8")
        else:
            self._send(404, json.dumps({"error": "not found"}), "application/json")

    def log_message(self, fmt, *args):
        if os.environ.get("STATUS_LOG_REQUESTS") == "1":
            super().log_message(fmt, *args)


def main():
    config = load_config()
    threading.Thread(target=refresh_loop, args=(config,), daemon=True).start()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    server.daemon_threads = True
    print(f"status page listening on :{PORT} with {len(config['checks'])} checks", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
