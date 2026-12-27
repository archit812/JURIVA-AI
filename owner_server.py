"""Owner-only AI service for development on macOS. No TCP listener or public file routes."""
import os
import sys
import threading
import socketserver
import tempfile
from pathlib import Path

from chat_api import WorkspaceHandler
from live_api import start_call


class PrivateAPI(WorkspaceHandler):
    def setup(self):
        self.request.settimeout(100)
        super().setup()

    def allowed(self):
        return self.headers.get("Host") == "localhost" and not self.headers.get("Origin")

    def do_GET(self):
        if self.allowed() and self.path == "/api/ai/live-status":
            return self.reply(200, enabled=bool(getattr(self.server, "live_key", "")))
        if not self.allowed() or self.path != "/api/ai/status":
            return self.reply(404, error="Unknown endpoint.")
        return super().do_GET()

    def do_POST(self):
        if self.path == "/api/ai/live":
            if not self.allowed():
                return self.reply(404, error="Unknown endpoint.")
            return start_call(self)
        return super().do_POST()

    def do_HEAD(self):
        return self.reply(405, error="Unsupported method.")


class Backend(socketserver.ThreadingUnixStreamServer):
    daemon_threads = True


def serve(key, live_key=""):
    if not key and not live_key:
        raise SystemExit("Juriva service credential unavailable")
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix='juriva-') as folder:
        path = Path(folder) / "api.sock"
        with Backend(str(path), PrivateAPI) as server:
            server.credential = key
            server.live_key = live_key
            print(str(path), flush=True)
            # The parent owns the write end of this pipe. Quit even on an abrupt app exit.
            def watch_parent():
                sys.stdin.buffer.read(1)
                server.shutdown()
            threading.Thread(target=watch_parent, daemon=True).start()
            server.serve_forever(poll_interval=0.25)


if __name__ == "__main__":
    from owner_keychain import load, load_live

    def optional(read):
        try:
            return read()
        except (RuntimeError, UnicodeError):
            return ""

    serve(optional(load), optional(load_live))
