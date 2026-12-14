"""Exercise the Windows launcher in a scratch directory with no external commands."""
import io
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from installer import manage


class LauncherTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory(prefix="companion-test-")
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()
        (self.root / "package.json").write_text('{"name":"ipsa-companion"}')
        self.enterContext(patch.object(manage, "ROOT", self.root))
        self.enterContext(patch.object(manage, "SERVER", self.root / "server.py"))
        self.enterContext(redirect_stdout(io.StringIO()))
        self.shortcut = self.enterContext(patch.object(manage, "shortcut"))

    def prepare_dist(self):
        manage.SERVER.touch()
        (self.root / "dist").mkdir()
        (self.root / "node_modules").mkdir()
        for asset in manage.ASSETS:
            (self.root / "dist" / asset).write_bytes(b"synthetic")

    def test_only_known_directories(self):
        for name in ("", "backend", "..", "node_modules/..", "../dist"):
            with self.assertRaises(ValueError):
                manage.checked_folder(name)
        for name in ("dist", "node_modules"):
            self.assertEqual(self.root / name, manage.checked_folder(name))

    @patch("builtins.input", return_value="DESINSTALLER")
    def test_preserve_unknown_directories(self, _):
        self.prepare_dist()
        self.assertEqual(1, manage.main(["uninstall"]))
        self.assertTrue((self.root / "dist" / "index.html").is_file())
        self.assertTrue((self.root / "node_modules").is_dir())

    @patch("subprocess.call", return_value=0)
    def test_launch_requires_completed_build(self, call):
        self.assertEqual(1, manage.main(["start"]))
        call.assert_not_called()
        self.prepare_dist()
        self.assertEqual(0, manage.main(["start"]))
        args, kwargs = call.call_args
        self.assertEqual(args[0][-2:], [str(manage.SERVER), "--open"])
        self.assertEqual(kwargs["cwd"], self.root)

    @patch("subprocess.run")
    @patch("shutil.which", return_value="npm.cmd")
    @patch.object(manage, "toolchain", return_value=True)
    def test_install_then_confirm_removal(self, _toolchain, _npm, run):
        self.prepare_dist()
        self.assertEqual(0, manage.main(["install"]))
        self.assertIn("--ignore-scripts", run.call_args_list[0].args[0])
        self.assertEqual(["npm.cmd", "run", "build"], run.call_args_list[1].args[0])
        self.shortcut.assert_called_once_with()
        self.assertTrue((self.root / "dist" / "companion.ico").is_file())
        with patch("builtins.input", return_value=""):
            self.assertEqual(0, manage.main(["uninstall"]))
        self.assertTrue(manage.ready())
        with patch("builtins.input", return_value="DESINSTALLER"):
            self.assertEqual(0, manage.main(["uninstall"]))
        self.shortcut.assert_called_with(remove=True)
        self.assertFalse((self.root / "dist").exists())
        self.assertFalse((self.root / "node_modules").exists())
        self.assertTrue(manage.SERVER.exists())
        self.assertTrue((self.root / "package.json").exists())
