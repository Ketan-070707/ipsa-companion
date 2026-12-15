import os
import sys
import tempfile
from pathlib import Path
from unittest import TestCase, skipUnless
from unittest.mock import patch
from backend import server


@skipUnless(sys.platform == "win32", "DPAPI")
class CredentialTest(TestCase):
    def test_roundtrip(self):
        with tempfile.TemporaryDirectory() as root, patch.dict(os.environ, LOCALAPPDATA=root):
            values = dict(account="f" * 32, token="synthetic-first", groq="synthetic-second")
            server.save_credentials(values)
            path = Path(root) / "IPSA Companion" / "tutor.dpapi"
            self.assertNotIn(b"synthetic", path.read_bytes())
            with patch("builtins.input", side_effect=AssertionError):
                self.assertEqual(len(server.configure_tutor()), 2)
            with patch("os.replace", side_effect=OSError):
                with self.assertRaises(OSError):
                    server.save_credentials(dict(values, groq="replacement"))
            self.assertEqual(server.read_credentials(), values)
            with patch("sys.stdin.isatty", return_value=True), patch("getpass.getpass", side_effect=["", "updated"]), patch("builtins.input", side_effect=["OUI", ""]):
                server.configure_tutor(edit=True)
            self.assertEqual(server.read_credentials(), dict(values, groq="updated"))
            path.write_bytes(b"invalid")
            self.assertEqual(server.configure_tutor(), [])
