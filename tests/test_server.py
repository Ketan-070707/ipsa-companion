import json
import secrets
from http.client import HTTPConnection
from threading import Thread
from unittest import TestCase
from unittest.mock import patch
from backend.server import Server


class LocalServer(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = Server(0)
        Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.server.session = None
        self.auth = "Bearer " + secrets.token_hex(32)

    def test_single_listener(self):
        with self.assertRaises(OSError):
            with Server(self.server.server_port):
                pass

    def call(self, endpoint, data=None, **headers):
        conn = HTTPConnection(self.server.authority, timeout=4)
        h = {"Authorization": self.auth, "Content-Type": "application/json", **headers}
        conn.request("GET" if data is None else "POST", endpoint,
                     None if data is None else json.dumps(data), h)
        response = conn.getresponse()
        payload = response.read()
        conn.close()
        return response.status, json.loads(payload)

    @patch("backend.server.HTTPSConnection")
    def test_online_tutor(self, conn):
        self.assertEqual(self.call("/tutor", {"question": "test"})[0], 403)
        header = {"Origin": self.server.origin}
        self.assertIn("inactive", self.call("/tutor", {"question": "test"}, **header)[1]["text"])
        conn.assert_not_called()
        self.server.providers = [("Cloudflare", "first.invalid", "/", "model", "secret1"),
                                 ("Groq", "second.invalid", "/", "model", "secret2")]
        try:
            from unittest.mock import Mock
            limited = Mock(status=429)
            ok = Mock(status=200)
            ok.read.return_value = b'{"choices":[{"message":{"content":"exemple"}}]}'
            conn.return_value.getresponse.side_effect = [ok, limited, ok, limited, limited]
            for expected in ["Cloudflare · exemple", "Groq · exemple", "Groq · Quota"]:
                response = self.call("/tutor", {"question": "test", "grades": "private"}, **header)
                self.assertIn(expected, response[1]["text"])
            self.assertEqual(conn.call_count, 5)
            self.assertNotIn("private", str(conn.return_value.request.call_args_list))
        finally:
            self.server.providers = []

    @patch("backend.server.edusign_feed", return_value="calendar")
    def test_edusign(self, feed):
        headers = {"Origin": self.server.origin, "Sec-Fetch-Site": "same-origin"}
        self.assertEqual(self.call("/edusign", {})[0], 403)
        self.assertEqual(self.call("/edusign", {"url":"foreign"}, **headers)[0], 403)
        feed.assert_not_called()
        for _ in range(2):
            self.assertEqual(self.call("/edusign", {}, **headers), (200, {"ics":"calendar"}))
        feed.assert_called_once()
        self.server.calendar_until = 0
        feed.side_effect = ValueError("private")
        self.assertEqual(self.call("/edusign", {}, **headers), (200, {"error":"unavailable"}))

    def test_denials(self):
        self.assertEqual(self.call("/noor/tasks")[0], 401)
        self.assertEqual(self.call("/bridge", {})[0], 403)
        self.assertEqual(self.call("/bridge", {}, Origin="https://invalid.example")[0], 403)
        self.assertEqual(self.call("/health", Host="example.org")[0], 403)
        self.assertEqual(self.call("/../package.json")[0], 404)

    def test_expiry_and_scope(self):
        body = {"scopes": ["tasks"], "snapshot": {"tasks": [], "grades": [16]}}
        self.assertEqual(self.call("/bridge", body, Origin=self.server.origin)[0], 200)
        self.assertEqual(self.call("/noor/tasks"), (200, []))
        self.assertEqual(self.call("/noor/grades")[0], 403)
        self.assertEqual(self.call("/noor/tasks", Authorization="Bearer "+secrets.token_hex(32))[0], 403)
        self.assertEqual(self.call("/noor/add", {})[0], 403)
        self.server.session["until"] = 0
        self.assertEqual(self.call("/noor/tasks")[0], 401)
        self.assertIsNone(self.server.session)

    def test_inbox(self):
        body = {"scopes": ["add"], "snapshot": {}}
        self.call("/bridge", body, Origin=self.server.origin)
        self.assertEqual(self.call("/noor/add", {"title":" ", "deadline":"x"})[0], 400)
        status, task = self.call("/noor/add", {"title":"Test", "deadline":"2027-02-04T10:00"})
        self.assertEqual(status, 202)
        self.assertEqual(self.call("/bridge", body, Origin=self.server.origin)[1]["inbox"][0]["id"],task["queued"])
        body["ack"] = [task["queued"]]
        self.assertEqual(self.call("/bridge", body, Origin=self.server.origin)[1]["inbox"], [])
        self.call("/revoke", {}, Origin=self.server.origin)
        self.assertEqual(self.call("/noor/add", {})[0], 401)

    @patch("backend.server.ollama")
    def test_intent(self, mocked):
        mocked.return_value = {"models":[{"name":"exemple"},{"name":"hosted-cloud"}]}
        self.assertEqual(self.call("/intent", {"question":""}, Origin=self.server.origin)[1], {"models":["exemple"]})
        mocked.side_effect = TimeoutError()
        self.assertEqual(self.call("/intent", {"question":"demain"}, Origin=self.server.origin)[0], 503)
