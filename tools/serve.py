#!/usr/bin/env python3
"""Serve the app at http://localhost so browsers allow camera access.

Also proxies chat requests to a local LM Studio server so the browser does
not need cross-origin access to port 1234.

Browsers only expose the camera on secure pages, and plain HTTP counts as
secure only on localhost. Run from anywhere:  python3 tools/serve.py [--port 8080]
"""

import argparse
import functools
import json
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LM_STUDIO_CHAT_URL = "http://127.0.0.1:1234/v1/chat/completions"
CHAT_TIMEOUT_S = 300


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        # Make the browser revalidate, so edits to js/ and css/ show up on reload.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_POST(self) -> None:
        if self.path != "/api/chat":
            self.send_error(404, "Not found")
            return

        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length)
        request = urllib.request.Request(
            LM_STUDIO_CHAT_URL,
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=CHAT_TIMEOUT_S) as response:
                payload = response.read()
                self.send_response(response.status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
        except urllib.error.HTTPError as err:
            payload = err.read()
            self.send_response(err.code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        except urllib.error.URLError as err:
            message = (
                "Could not reach LM Studio at http://127.0.0.1:1234. "
                "Start the local server in LM Studio's Developer tab."
            )
            detail = getattr(err, "reason", err)
            payload = json.dumps({"error": {"message": message, "detail": str(detail)}}).encode()
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()

    handler = functools.partial(Handler, directory=ROOT)
    with ThreadingHTTPServer(("localhost", args.port), handler) as server:
        print(f"Serving {ROOT} at http://localhost:{args.port}/ (Ctrl+C to stop)")
        print(f"Chat proxy: POST /api/chat -> {LM_STUDIO_CHAT_URL}")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
