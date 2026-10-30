"""Minimal Alertmanager webhook receiver for local and demo notification tests.

Alertmanager cannot interpolate environment variables into its configuration, so
a webhook URL checked into Git is only safe when it points at an internal
service like this one. It prints each delivered alert batch to stdout so the
delivery path (Prometheus -> Alertmanager -> receiver) can be verified without
any external account or credential.

To deliver to a real destination later, change the receiver in
alertmanager.yml and mount the credential (SMTP password or webhook URL) as a
git-ignored secret file instead of committing it.
"""

import datetime
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ALERTS_PATH = "/alerts"
HEALTH_PATHS = ("/healthz", "/-/healthy")


class AlertSinkHandler(BaseHTTPRequestHandler):
    server_version = "alert-sink/1"

    def _respond(self, status, body=b""):
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)

    def do_GET(self):
        if self.path in HEALTH_PATHS:
            self._respond(200, b"ok\n")
        else:
            self._respond(404, b"not found\n")

    def do_POST(self):
        if self.path != ALERTS_PATH:
            self._respond(404, b"not found\n")
            return

        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            self._respond(400, b"invalid content-length\n")
            return

        raw = self.rfile.read(length) if length else b"{}"
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            print("alert-sink: rejected malformed webhook payload", flush=True)
            self._respond(400, b"invalid json\n")
            return

        alerts = payload.get("alerts") or []
        for alert in alerts:
            labels = alert.get("labels") or {}
            annotations = alert.get("annotations") or {}
            print(
                "alert-sink: status={} alertname={} severity={} service={} summary={}".format(
                    alert.get("status", payload.get("status", "unknown")),
                    labels.get("alertname", "?"),
                    labels.get("severity", "?"),
                    labels.get("service", labels.get("job", "-")),
                    annotations.get("summary", "-"),
                ),
                flush=True,
            )

        print(
            "alert-sink: batch received={} group_status={} at={}".format(
                len(alerts),
                payload.get("status", "unknown"),
                datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
            ),
            flush=True,
        )
        self._respond(202, b"accepted\n")

    def log_message(self, fmt, *args):
        # Health probes arrive every 30s; keep stdout to alert deliveries only.
        pass


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    server = ThreadingHTTPServer(("0.0.0.0", port), AlertSinkHandler)
    print("alert-sink: listening on 0.0.0.0:{}".format(port), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
