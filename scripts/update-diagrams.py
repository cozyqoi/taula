"""Generate the ER source from Prisma; optionally export both diagrams via Kroki."""
from pathlib import Path
import re
import sys
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "diagrams"
OUT.mkdir(parents=True, exist_ok=True)
schema = (ROOT / "prisma/schema.prisma").read_text(encoding="utf-8")
models = dict(re.findall(r"model\s+(\w+)\s*\{(.*?)^\}", schema, re.MULTILINE | re.DOTALL))
lines = ["%% Generated from prisma/schema.prisma by scripts/update-diagrams.py", "erDiagram", "    direction LR"]
relations = []
for model, body in models.items():
    lines.append(f"    {model} {{")
    fks = set(re.findall(r"fields:\s*\[([\w]+)\]", body))
    composite_pks = {name.strip() for group in re.findall(r"@@id\(\[([^]]+)\]",body) for name in group.split(',')}
    for line in body.splitlines():
        match = re.match(r"\s*(\w+)\s+([\w]+)(\?|\[\])?(.*)", line)
        if not match:
            continue
        field, typ, suffix, attrs = match.groups()
        if typ in models:
            if "@relation" in attrs:
                fk = re.search(r"fields:\s*\[(\w+)\]", attrs).group(1)
                unique = re.search(rf"\b{fk}\s+[^\n]*@(?:unique|id)\b",body) is not None
                right = "o|" if unique else "o{"
                relations.append(f'    {typ} {"|o" if suffix == "?" else "||"}--{right} {model} : "{fk}"')
            continue
        flags = [flag for flag, condition in [("PK", "@id" in attrs or field in composite_pks), ("FK", field in fks), ("UK", "@unique" in attrs)] if condition]
        lines.append(f'        {typ} {field}{" " + ",".join(flags) if flags else ""}{chr(32) + chr(34) + "nullable" + chr(34) if suffix == "?" else ""}')
    # Account has a composite unique key; documented below rather than claiming per-field uniqueness.
    lines.append("    }")
lines.extend(relations)
if "--use-case-only" not in sys.argv:
    (OUT / "er.mmd").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("Generated docs/diagrams/er.mmd from the current Prisma schema")
if "--render" in sys.argv or "--use-case-only" in sys.argv:
    diagrams = [("use-case", "plantuml", "puml")] if "--use-case-only" in sys.argv else [("er", "mermaid", "mmd"), ("use-case", "plantuml", "puml")]
    for name, language, ext in diagrams:
        source = (OUT / f"{name}.{ext}").read_bytes()
        request = urllib.request.Request(f"https://kroki.io/{language}/svg", data=source,
            headers={"Content-Type": "text/plain; charset=utf-8", "User-Agent": "TAULA-diagrams/1.0"})
        svg = urllib.request.urlopen(request, timeout=45).read()
        if b"<svg" not in svg:
            raise RuntimeError(f"Renderer did not return SVG for {name}")
        (OUT / f"{name}.svg").write_bytes(svg)
        print(f"Exported docs/diagrams/{name}.svg")
