"""Serve the workspace, sandboxed tools and optional chat on loopback."""
from http.server import ThreadingHTTPServer
from chat_api import WorkspaceHandler
from pathlib import Path
from shutil import copyfile
import argparse
import gzip
import subprocess

root = Path(__file__).resolve().parent
app = root / "app"


def prepare():
    packages = root / "node_modules"
    if (packages / "esbuild").is_dir():
        subprocess.run(["node", "-e", """require('esbuild').buildSync({
          entryPoints:['editor-vendor.mjs'], minify:true, format:'esm',
          bundle:true, outfile:'app/vendor/editor.js'
        })"""], cwd=root, check=True)
        subprocess.run(["node", "-e", """require('esbuild').buildSync({
          stdin:{contents:"import {parquetReadObjects,parquetMetadata} from 'hyparquet';self.archiveReader={parquetReadObjects,parquetMetadata}", resolveDir:process.cwd()},
          minify:true, bundle:true, outfile:'app/vendor/archive.js'
        })"""],cwd=root,check=True)
        subprocess.run(["node", "-e", """require('esbuild').buildSync({
          stdin:{contents:"import qr from 'qrcode';export default qr",resolveDir:process.cwd()},
          bundle:true,format:'esm',minify:true,outfile:'app/vendor/qr.js'
        })"""], cwd=root, check=True)
        copyfile(packages / "prosemirror-view/style/prosemirror.css", app / "vendor/editor.css")
        licenses = [packages / "qrcode/license", packages / "dijkstrajs/LICENSE.md", packages / "pngjs/LICENSE"] + sorted(packages.glob("prosemirror-*/LICENSE")) + [
            packages / name / "LICENSE" for name in ("diff", "fflate", "orderedmap", "rope-sequence", "w3c-keyname", "hyparquet")]
        (app / "vendor/LICENSES.txt").write_text("\n".join(
            path.parent.name + "\n" + path.read_text(encoding="utf8") for path in licenses
        ), encoding="utf8")
    else:
        print("Run npm ci to enable the drafting studio.")
    core = packages / "tesseract.js-core"
    if core.is_dir():
        assets = app / "ocr"
        assets.mkdir(exist_ok=True)
        (assets / "worker.js").write_bytes((core / "tesseract-core-lstm.wasm.js").read_bytes()
                                           + b"\n" + (root / "ocr-worker.js").read_bytes())
        copyfile(core / "LICENSE", assets / "LICENSE")
        for code in ("eng", "hin", "ben", "mar", "tam", "tel", "guj"):
            model = packages / "@tesseract.js-data" / code / "4.0.0_best_int" / f"{code}.traineddata.gz"
            (assets / f"{code}.bin").write_bytes(gzip.decompress(model.read_bytes()))
    elif not (app / "ocr" / "worker.js").exists():
        print("Install pinned dependencies with npm ci to enable local OCR.")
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
