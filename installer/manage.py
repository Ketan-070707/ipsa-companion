"""Lifecycle for the portable Windows copy. No administrator account required."""

import http.client
import json
from pathlib import Path
import shutil
import struct
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ("index.html", "manifest.webmanifest", "app-192.png", "sw.js")
SERVER = ROOT / "backend" / "server.py"


def checked_folder(name: str, *, generated=False) -> Path:
    """Reject symlinks and junctions before npm, Vite or rmtree touch a folder."""
    if name not in ("dist", "node_modules"):
        raise ValueError("Dossier inconnu.")
    path = ROOT / name
    resolved = path.resolve()
    if resolved.parent != ROOT or resolved != path or path.is_symlink():
        raise ValueError(f"{name} pointe vers un autre emplacement. Opération annulée.")
    if path.exists() and not path.is_dir():
        raise ValueError(f"{name} n'est pas un dossier.")
    if generated and path.is_dir():
        marker = path / ".ipsa-managed"
        if marker.is_symlink() or not marker.is_file() or marker.read_text() != "ipsa-companion":
            raise ValueError(f"{name} n'a pas été créé par cet installateur. Dossier conservé.")
    return path


def ready() -> bool:
    return SERVER.is_file() and all((ROOT / "dist" / name).is_file() for name in ASSETS)


def toolchain() -> bool:
    print("Python", sys.version.split()[0])
    node, npm = shutil.which("node.exe"), shutil.which("npm.cmd")
    if not node or not npm:
        print("Installez Node.js LTS avec npm, puis ouvrez une nouvelle fenêtre.")
        return False
    version = subprocess.check_output([node, "-v"], text=True).strip().lstrip("v")
    major, minor = (int(value) for value in version.split(".")[:2])
    compatible = major == 22 and minor >= 13 or major == 24 or major >= 26
    print("Node.js", version, "· npm", subprocess.check_output([npm, "-v"], text=True).strip())
    if not compatible:
        print("Utilisez Node.js 22.13+ (22.x), 24.x ou 26 et versions ultérieures.")
    return compatible


def shortcut(remove: bool = False):
    # No interpolation of project paths into PowerShell. Never replace an unrelated shortcut.
    script = r"""
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
$target = Join-Path $root 'Demarrer_IPSA_Companion.bat'
$desktop = [Environment]::GetFolderPath('DesktopDirectory')
$link = Join-Path $desktop 'IPSA Companion.lnk'
$exists = Test-Path -LiteralPath $link
if ($exists -and ((Get-Item -LiteralPath $link).Attributes -band [IO.FileAttributes]::ReparsePoint)) { exit 1 }
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($link)
if ($exists -and $shortcut.TargetPath -ne $target) { exit 1 }
"""
    if remove:
        script += "if ($exists) { Remove-Item -LiteralPath $link }"
    else:
        script += r"""
$shortcut.TargetPath = $target
$shortcut.WorkingDirectory = $root
$shortcut.IconLocation = (Join-Path $root 'dist\companion.ico') + ',0'
$shortcut.Description = 'IPSA Companion'
$shortcut.Save()
"""
    try:
        # Keep the PowerShell command literal, with no user-controlled program text.
        result = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
            cwd=ROOT, capture_output=True, timeout=30
        )
        if result.returncode == 0:
            print("Raccourci Bureau supprimé ou absent." if remove else "Raccourci Bureau installé.")
            return
    except (OSError, subprocess.TimeoutExpired):
        pass
    print("Raccourci Bureau inchangé. Vérifiez le nom du raccourci et vos droits.")


def install() -> int:
    if not toolchain():
        print("https://nodejs.org/fr/download")
        return 1
    for name in ("node_modules", "dist"):
        checked_folder(name)
    print("Installation des dépendances du projet…", flush=True)
    subprocess.run([shutil.which("npm.cmd"), "ci", "--include=dev", "--ignore-scripts",
                    "--no-fund", "--no-audit"], cwd=ROOT, check=True)
    subprocess.run([shutil.which("npm.cmd"), "run", "build"], cwd=ROOT, check=True)
    if not ready():
        raise ValueError("Fichiers manquants après la compilation.")
    for name in ("node_modules", "dist"):
        marker = checked_folder(name) / ".ipsa-managed"
        with marker.open("x") as f:
            f.write("ipsa-companion")
    png = (ROOT / "dist" / "app-192.png").read_bytes()
    header = struct.pack("<HHHBBBBHHII", 0, 1, 1, 192, 192, 0, 0, 1, 32, len(png), 22)
    with (ROOT / "dist" / "companion.ico").open("xb") as icon:
        icon.write(header + png)
    shortcut()
    print("Installation terminée. Ouvrez Demarrer_IPSA_Companion.bat.")
    return 0


def check() -> int:
    can_build = toolchain()
    print("Application prête." if ready() else "Fichiers manquants. Lancez Installer_IPSA_Companion.bat.")
    conn = http.client.HTTPConnection("127.0.0.1", 4174, timeout=3)
    try:
        conn.request("GET", "/")
        reply = conn.getresponse()
        if reply.status == 200 and b"IPSA Companion" in reply.read(8192):
            print("IPSA Companion répond sur http://127.0.0.1:4174/")
        else:
            print("Réponse inattendue sur le port 4174. Vérifiez les applications ouvertes.")
            return 1
    except ConnectionRefusedError:
        print("Serveur arrêté. C'est normal avant le premier démarrage.")
    except (http.client.HTTPException, OSError):
        print("Serveur local inaccessible. Vérifiez le port 4174.")
        return 1
    finally:
        conn.close()
    return 0 if ready() and can_build else 1


def uninstall() -> int:
    print("Fermez le serveur et l'application avant de continuer.")
    print("Les dossiers générés dist et node_modules ainsi que le raccourci de cette copie seront retirés.")
    print("Le code source, les sauvegardes et les données de votre navigateur seront conservés.")
    if input("Tapez DESINSTALLER pour confirmer : ").strip() != "DESINSTALLER":
        print("Annulé.")
        return 0
    kept = False
    for name in ("dist", "node_modules"):
        try:
            path = checked_folder(name, generated=True)
            if path.exists():
                shutil.rmtree(path)
        except (ValueError, OSError) as exc:
            kept = True
            print(f"Vérifiez {name}.", exc)
    shortcut(remove=True)
    return int(kept)


def start() -> int:
    if not ready():
        print("Installation incomplète. Lancez Installer_IPSA_Companion.bat.")
        return 1
    print("Gardez cette fenêtre ouverte. Ctrl+C pour arrêter le serveur.", flush=True)
    return subprocess.call([sys.executable, "-B", str(SERVER), "--open"], cwd=ROOT)


def main(argv: list[str]) -> int:
    actions = {"check": check, "install": install, "uninstall": uninstall, "start": start}
    if len(argv) != 1 or argv[0] not in actions:
        return 2
    if json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["name"] != "ipsa-companion":
        raise ValueError("Ce dossier ne correspond pas à IPSA Companion.")
    return actions[argv[0]]()


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        print("Opération interrompue.", error)
        print("Consultez docs/installation.md puis relancez le diagnostic.")
        sys.exit(1)
    except (KeyboardInterrupt, EOFError):
        print("Opération interrompue.")
        sys.exit(0)
