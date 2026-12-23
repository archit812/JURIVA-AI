"""Run only against a temporary local socket and in-process provider fixture."""
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
from local_inbox import inbox
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from owner_server import Backend, PrivateAPI


def fixture(req, timeout):
    assert req.get_header("Authorization") == "Bearer fictional-test"
    body = json.loads(req.data)
    assert body["model"] == "openai/gpt-6.3-astra"
    if 'tools' in body:
        name=body['tool_choice']['function']['name']
        args={"skill":"Case summary","ids":[1]} if name=="read_sources" else {"title":"Mock draft","body":"Example","checks":[],"evidence":[]}
        call={"type":"function","function":{"name":name,"arguments":json.dumps(args)}}
        choice={"finish_reason":"tool_calls","message":{"tool_calls":[call]}}
    else:
        assert json.loads(body["messages"][1]["content"])=={"record":"","question":"Hi"}
        choice={"finish_reason":"stop","message":{"content":"Mock answer"}}
    return io.BytesIO(json.dumps({"choices":[choice]}).encode())


with tempfile.TemporaryDirectory(dir="/private/tmp") as d, patch("chat_api.urlopen",side_effect=fixture) as upstream:
    folder=Path(d)/'juriva-ai'
    folder.mkdir(mode=0o700)
    with Backend(str(folder/'service.sock'),PrivateAPI) as server, inbox(d) as mailbox:
        threading.Thread(target=mailbox.serve_forever,daemon=True).start()
        server.credential="fictional-test"
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            subprocess.run([sys.argv[1]],env=dict(os.environ,TMPDIR=d+'/',JURIVA_INBOX_PORT=str(mailbox.server_port)),timeout=50,check=True)
            assert upstream.call_count==4 and mailbox.checked
            print('Loopback inbox received one fictional message and verified delivery status')
        finally:
            mailbox.shutdown()
            server.shutdown()
