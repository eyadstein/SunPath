# Local dev server: same as `python3 -m http.server` but tells the browser
# not to cache, so code changes show up on a normal reload.
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    print("SunPath running at http://localhost:8000")
    ThreadingHTTPServer(("", 8000), NoCacheHandler).serve_forever()
