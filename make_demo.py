#!/usr/bin/env python3
"""Puts the app into one page, demo.html, that needs no server: made-up entries, kept only in the visitor's browser.
Any web host can serve it. Run this again after changing anything in web/."""
import base64, hashlib, re
from pathlib import Path
here = Path(__file__).resolve().parent
read = lambda n: (here / "web" / n).read_text(encoding="utf-8")
b64 = lambda n: base64.b64encode((here / "web" / n).read_bytes()).decode()
font, icon = "data:font/woff2;base64," + b64("onest.woff2"), "data:image/png;base64," + b64("icon.png")
page, css = read("index.html"), read("style.css").replace("url(onest.woff2)", f"url({font})")
code = "\n".join(read(n) for n in ("icons.js", "store.js", "app.js"))
assert "</script" not in code and "</style" not in css
sha = base64.b64encode(hashlib.sha256(f"\n{code}\n".encode()).digest()).decode()
# This rule stops the page from sending anything anywhere, whatever is typed into it.
rule = f"default-src 'none'; script-src 'sha256-{sha}'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'"
page = page.replace('<html lang="en">', '<html lang="en" data-demo>').replace("<title>North Star</title>", f'<meta http-equiv="Content-Security-Policy" content="{rule}"><title>North Star demo</title>')
page = page.replace('href="icon.png"', f'href="{icon}"').replace('<link rel="stylesheet" href="style.css">', f"<style>\n{css}</style>")
page = re.sub(r'(<script src="[a-z]+\.js"></script>)+', lambda m: f"<script>\n{code}\n</script>", page)
terms = (here / "LICENSE.md").read_text(encoding="utf-8").split("\n")[0] + "\nPolyForm Noncommercial License 1.0.0: https://polyformproject.org/licenses/noncommercial/1.0.0"
notes = "\n\n".join([terms, *((here / n).read_text(encoding="utf-8") for n in ("THIRD-PARTY.md", "OFL.txt"))])
assert "--" + ">" not in notes
page = page.replace("<!DOCTYPE html>\n", f"<!DOCTYPE html>\n<!--\n{notes}\n-->\n", 1)
assert not re.search(r'(src|href)="(?!data:|#)', page.split("<script>")[0])
(here / "demo.html").write_text(page, encoding="utf-8", newline="\n")
print("demo.html", len(page) // 1024, "KB")
