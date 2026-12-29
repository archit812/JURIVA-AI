"""Juriva AI service. Only the backend may resolve credentials or select a model."""
import json
import os
import re
import threading
from http.server import SimpleHTTPRequestHandler
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, HTTPRedirectHandler, build_opener

from agent_api import agent_payload, arguments

INSTRUCTIONS = Path(__file__).with_name("chat-instructions.txt").read_text(encoding="utf8").strip()
MODEL = "openai/gpt-6.3-astra"
SLOTS = threading.BoundedSemaphore(3)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


urlopen = build_opener(NoRedirect()).open


def chat_payload(data):
    if set(data) != {"question", "context"}:
        raise ValueError()
    q, context = data["question"], data["context"]
    if not (isinstance(q, str) and q.strip() and len(q) <= 2000 and isinstance(context, str) and len(context) <= 30000):
        raise ValueError()
    return {"max_tokens": 4000, "messages": [
        {"role": "system", "content": INSTRUCTIONS},
        {"role": "user", "content": json.dumps({"record": context, "question": q}, ensure_ascii=False)}]}


def complete(payload, model, credential, stage=None):
    body = json.dumps(dict(payload, model=model), ensure_ascii=False).encode()
    req = Request("https://openrouter.ai/api/v1/chat/completions", data=body,
                  headers={"Authorization": "Bearer " + credential, "Content-Type": "application/json",
                           "X-Title": "Juriva AI"})
    with urlopen(req, timeout=90) as result:
        raw = result.read(2_000_001)
    if len(raw) > 2_000_000 or credential.encode() in raw:
        raise ValueError()
    response = json.loads(raw)
    choice = response["choices"][0]
    if stage:
        result = arguments(choice, stage)
    else:
        text = choice["message"].get("content")
        if choice.get("finish_reason") != "stop" or not isinstance(text, str) or not text.strip():
            raise ValueError()
        result = {"answer": text.strip(), "model": model}
    usage = response.get("usage")
    total = usage.get("total_tokens") if isinstance(usage, dict) else None
    if type(total) is int and 0 <= total <= 100_000_000:
        result["_tokens"] = total
    return result


class WorkspaceHandler(SimpleHTTPRequestHandler):
    # The owner service uses a private Unix socket. The browser preview never inherits its key.
    def credential(self):
        return getattr(self.server, 'credential', os.environ.get('OPENROUTER_API_KEY', '')).strip()

    def model(self):
        return os.environ.get('JURIVA_MODEL', '').strip() or MODEL

    def log_message(self, *args):
        pass

    def reply(self, status, **payload):
        data = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/api/ai/status":
            return self.reply(200, enabled=bool(self.credential()), model=self.model())
        return super().do_GET()

    def allowed(self):
        host = "127.0.0.1:" + str(self.server.server_port)
        return self.headers.get("Origin") == "http://" + host and self.headers.get("Host") == host

    def do_POST(self):
        if self.path not in ("/api/ai/chat", "/api/ai/agent"):
            return self.reply(404, error="Unknown endpoint.")
        if not self.allowed() or self.headers.get_content_type() != "application/json":
            return self.reply(403, error="Access denied.")
        agent = self.path == "/api/ai/agent"
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= (600000 if agent else 160000):
                return self.reply(413, error="Select fewer records.")
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict) or re.search(r"sk-or-[a-zA-Z0-9_-]{8,}", json.dumps(data)):
                raise ValueError()
            payload = agent_payload(data) if agent else chat_payload(data)
        except (ValueError, TypeError, KeyError, RecursionError):
            return self.reply(400, error="Check your question and selected records.")
        key = self.credential()
        if not key:
            return self.reply(503, error="Juriva AI is currently unavailable. Your local tools still work.")
        if not SLOTS.acquire(blocking=False):
            return self.reply(429, error="Juriva AI is busy. Please retry shortly.")
        try:
            result = complete(payload, self.model(), key, data.get("stage"))
        except HTTPError as exc:
            if exc.code == 429:
                return self.reply(429, error="Juriva AI is busy. Please retry shortly.")
            return self.reply(502, error="Juriva AI is temporarily unavailable. Please try again later.")
        except (OSError, ValueError, IndexError, KeyError, TypeError, AttributeError, RecursionError):
            return self.reply(502, error="No complete response. Please try again.")
        finally:
            SLOTS.release()
        self.reply(200, **result)
