import io
import json
import os
import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from unittest.mock import patch

from chat_api import WorkspaceHandler


class ChatTests(unittest.TestCase):
    def setUp(self):
        server=ThreadingHTTPServer(("127.0.0.1",0),WorkspaceHandler)
        self.addCleanup(server.server_close)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.shutdown)
        self.port=server.server_port
        self.host="127.0.0.1:"+str(self.port)

    def request(self, payload=None, origin=None, path="/api/ai/chat"):
        client=HTTPConnection(self.host,timeout=4)
        self.addCleanup(client.close)
        if payload is None:
            client.request("GET","/api/ai/status")
        else:
            client.request("POST",path,json.dumps(payload),
                           {"Content-Type":"application/json", "Origin":origin or "http://"+self.host})
        res=client.getresponse()
        return res.status,json.load(res)

    @patch("chat_api.urlopen")
    def test_send(self,upstream):
        data={"question":"Summarise this","context":"[Notes] Sample note"}
        with patch.dict(os.environ,{"OPENROUTER_API_KEY":""}):
            self.assertFalse(self.request()[1]["enabled"])
            self.assertEqual(self.request(data)[0],503)
        with patch.dict(os.environ,{"OPENROUTER_API_KEY":"test-secret","JURIVA_MODEL":"test-model"}):
            self.assertNotIn("test-secret",str(self.request()))
            self.assertEqual(self.request(data,origin="https://example.org")[0],403)
            self.assertEqual(self.request(dict(data,private="private"))[0],400)
            self.assertEqual(self.request(dict(data,context="x"*30001))[0],400)
            upstream.assert_not_called()
            upstream.return_value=io.BytesIO(json.dumps({"choices":[
                {"finish_reason":"stop","message":{"content":"Mock reply"}}]}).encode())
            self.assertEqual(self.request(data),(200,{"model":"test-model","answer":"Mock reply"}))
            req=upstream.call_args.args[0]
            self.assertEqual(req.full_url,"https://openrouter.ai/api/v1/chat/completions")
            self.assertEqual(json.loads(req.data)["messages"][1]["role"], "user")
            self.assertNotIn(b"test-secret",req.data)
            upstream.side_effect=TimeoutError("no connection")
            self.assertEqual(self.request(data)[0],502)


    @patch("chat_api.urlopen")
    def test_token_metadata(self, upstream):
        with patch.dict(os.environ,{"OPENROUTER_API_KEY":"test-secret"}):
            for raw in [None, -1, True, "100", 100000001, 0, 445]:
                upstream.return_value=io.BytesIO(json.dumps({
                    "choices":[{"finish_reason":"stop","message":{"content":"Answer"}}],
                    "usage":{"total_tokens":raw,"extra":"private"}
                }).encode())
                code, result=self.request({"question":"Test","context":""})
                self.assertEqual(code,200)
                self.assertNotIn("private",str(result))
                if type(raw) is int and 0 <= raw <= 100000000:
                    self.assertEqual(result["_tokens"],raw)
                else:
                    self.assertNotIn("_tokens",result)

    @patch("chat_api.urlopen")
    def test_agent(self, upstream):
        task={"stage":"plan","task":"Summarize","records":json.dumps([{"id":1,"label":"Facts","kind":"Key facts"}])}
        send=lambda body:self.request(body,path="/api/ai/agent")
        with patch.dict(os.environ,{"OPENROUTER_API_KEY":"test-secret","JURIVA_MODEL":""}):
            self.assertEqual(send(dict(task,stage="file"))[0],400)
            self.assertEqual(send(dict(task,model="override"))[0],400)
            self.assertEqual(send(dict(task,records='[{"text":"not a label"}]'))[0],400)
            upstream.assert_not_called()
            plan={"skill":"Case summary","ids":[1]}
            def reply(name,content):
                call={"type":"function","function":{"name":name,"arguments":json.dumps(content)}}
                return io.BytesIO(json.dumps({"choices":[{"message":{"tool_calls":[call]},"finish_reason":"tool_calls"}]}).encode())
            upstream.return_value=reply("read_sources",plan)
            self.assertEqual(send(task),(200,plan))
            payload=json.loads(upstream.call_args.args[0].data)
            self.assertEqual(payload["model"],"openai/gpt-6.3-astra")
            self.assertEqual(payload["tool_choice"]["function"]["name"],"read_sources")
            self.assertTrue(payload["tools"][0]["function"]["strict"])
            upstream.return_value=reply("unexpected",plan)
            self.assertEqual(send(task)[0],502)
            draft={"title":"Memo","body":"Draft","checks":[],"evidence":[]}
            upstream.return_value=reply("prepare_document",draft)
            task["stage"]="write"
            task["records"]=json.dumps({"skill":"Case summary","sources":[{"id":1,"label":"Facts","text":"Sample","kind":"Key facts"}]})
            self.assertEqual(send(task),(200,draft))
            task["stage"]="digest"
            digest={"points":[{"section":"Facts","text":"Example","evidence":[{"id":1,"quote":"Sample"}]}]}
            upstream.return_value=reply("summarise_documents",digest)
            self.assertEqual(send(task),(200,digest))
            upstream.return_value=reply("prepare_document",draft)
            self.assertEqual(send(task)[0],502)
            self.assertNotIn("test-secret",str(self.request()))
