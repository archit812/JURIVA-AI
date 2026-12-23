"""Serve the workspace, sandboxed tools and optional chat on loopback."""
from http.server import ThreadingHTTPServer
from chat_api import WorkspaceHandler
from pathlib import Path
from shutil import copyfile
import argparse

root = Path(__file__).resolve().parent
app = root / "app"


def prepare():
    source = root / "Premium UI" / "Prototype"
    target = app / "premium"
    target.mkdir(exist_ok=True)
    for name in ("app.js", "app.css", "interactions.css", "premium.css"):
        copyfile(source / name, target / name)
    html = (source / "index.html").read_text(encoding="utf8")
    embedded = '<link rel="stylesheet" href="../embedded.css">'
    embedded += '<link rel="stylesheet" href="../palettes.css" media="screen">'
    embedded += '<script src="../embedded-palette.js"></script><script src="../zoom.js"></script>'
    (target / "index.html").write_text(html.replace("</head>", embedded + "\n</head>"), encoding="utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--prepare", action="store_true", help="Refresh only the static preview files")
    args = parser.parse_args()
    prepare()
    if not args.prepare:
        from functools import partial
        handler = partial(WorkspaceHandler, directory=str(app))
        with ThreadingHTTPServer(("127.0.0.1", 5184), handler) as server:
            print("Juriva is ready at http://127.0.0.1:5184/")
            server.serve_forever()
