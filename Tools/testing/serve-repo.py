import http.server
import socketserver
import threading

ROOT = r"D:\PICS~Pictures\Gerbon Movies\gerbon-mov"
PORT = 8932


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean.rstrip("/") == "/profile":
            path = "/profile.html"
        elif clean.rstrip("/") == "/discover":
            path = "/discover.html"
        return super().translate_path(path)

    def log_message(self, *args):
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


with Server(("127.0.0.1", PORT), Handler) as httpd:
    httpd.serve_forever()
