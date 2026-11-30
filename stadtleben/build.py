#!/usr/bin/env python3
"""Baut Stadtleben aus src/ zu einer einzigen, eigenständigen HTML-Datei.

Aufruf:  python3 stadtleben/build.py [--artifact PFAD]

Erzeugt stadtleben/Stadtleben.html (vollständiges Dokument, per Doppelklick
im Browser spielbar). Mit --artifact wird zusätzlich eine Variante ohne
<html>/<head>/<body>-Gerüst geschrieben, wie sie für Claude-Artifacts gebraucht wird.
"""
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
THREE_URL = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"
FONTS = (
    '<link rel="preconnect" href="https://fonts.googleapis.com">\n'
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
    '<link href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@500;600;700;800&display=swap" rel="stylesheet">'
)


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def parts():
    js = "\n".join(p.read_text(encoding="utf-8") for p in sorted(SRC.glob("*.js")))
    js = js.replace("</script", "<\\/script")
    script = (
        f'<script src="{THREE_URL}"></script>\n'
        "<script>\n(function () {\n'use strict';\n" + js + "\n})();\n</script>\n"
    )
    head = (
        "<title>Stadtleben</title>\n"
        '<meta name="claude:viewport-fit-sides" content="cover">\n'
        + FONTS
        + "\n<style>\n"
        + read("style.css")
        + "\n</style>\n"
    )
    return head, read("body.html"), script


def main():
    head, body, script = parts()
    standalone = (
        "<!doctype html>\n<html lang=\"de\">\n<head>\n<meta charset=\"utf-8\">\n"
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">\n'
        '<meta name="theme-color" content="#ffd21f">\n'
        + head
        + "</head>\n<body>\n"
        + body
        + script
        + "</body>\n</html>\n"
    )
    out = ROOT / "Stadtleben.html"
    out.write_text(standalone, encoding="utf-8")
    print(f"geschrieben: {out} ({len(standalone) // 1024} KB)")
    if "--artifact" in sys.argv:
        target = pathlib.Path(sys.argv[sys.argv.index("--artifact") + 1])
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(head + body + script, encoding="utf-8")
        print(f"geschrieben: {target}")


if __name__ == "__main__":
    main()
