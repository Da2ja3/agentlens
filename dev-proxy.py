#!/usr/bin/env python3
"""Dev-only local proxy for AgentLens screenshots and local testing.

Forwards every request to https://api.coingecko.com/api/v3 and returns the
response with CORS headers, so a headless browser with no direct egress can
still load live CoinGecko data. Not part of the shipped app.

Usage: python3 dev-proxy.py  (listens on http://localhost:8472)
Then open the app with ?apiBase=http://localhost:8472
"""
import json
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE = "https://api.coingecko.com/api/v3"


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = BASE + self.path
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=20) as res:
                body = res.read()
                self.send_response(res.status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(body)
        except Exception as e:
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(e)}).encode())

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8472), Handler).serve_forever()
