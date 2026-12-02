#!/usr/bin/env python3
"""Serve the app at http://localhost so browsers allow camera access.

Browsers only expose the camera on secure pages, and plain HTTP counts as
secure only on localhost. Run from anywhere:  python3 tools/serve.py [--port 8080]
"""

import argparse
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        # Make the browser revalidate, so edits to js/ and css/ show up on reload.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()

    handler = functools.partial(Handler, directory=ROOT)
    with ThreadingHTTPServer(("localhost", args.port), handler) as server:
        print(f"Serving {ROOT} at http://localhost:{args.port}/ (Ctrl+C to stop)")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
