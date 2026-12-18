"""Create deterministic, local SVG illustrations for seed artifacts (no dependencies)."""
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src" / "data" / "products.json"
OUT = ROOT / "public" / "assets" / "placeholders"
OUT.mkdir(parents=True, exist_ok=True)
products = json.loads(DATA.read_text(encoding="utf-8"))
palettes = {
    "fantasy": ("#0d1832", "#583977", "#dec4f2"),
    "historical": ("#191b28", "#88552f", "#f0cf96"),
    "space": ("#071c32", "#225f84", "#b8eaff"),
    "future": ("#1d1836", "#864b73", "#f5bfd3"),
}

for index, product in enumerate(products):
    bg, mid, light = palettes[product["market"]]
    shape = index % 5
    glyphs = [
        '<circle cx="400" cy="370" r="122" fill="none" stroke="url(#gold)" stroke-width="13"/><circle cx="400" cy="370" r="75" fill="none" stroke="url(#gold)" stroke-width="3"/><path d="M400 195 428 342 550 370 428 398 400 545 372 398 250 370 372 342Z" fill="url(#gold)"/>',
        '<path d="M255 455 280 295 350 365 400 245 450 365 520 295 545 455Z" fill="url(#gold)" opacity=".92"/><path d="M280 480h240M300 500h200" stroke="url(#gold)" stroke-width="14" stroke-linecap="round"/>',
        '<path d="M265 255q70-35 135 8 65-43 135-8v245q-65-35-135 8-70-43-135-8Z" fill="none" stroke="url(#gold)" stroke-width="17"/><path d="M400 263v245M305 320q40-10 70 9M425 329q30-19 70-9M305 370q40-10 70 9M425 379q30-19 70-9" stroke="url(#gold)" stroke-width="6" fill="none"/>',
        '<path d="M400 185 462 367 400 548 338 367Z" fill="url(#gold)"/><circle cx="400" cy="365" r="45" fill="url(#gem)" stroke="#f7e5c5" stroke-width="6"/><path d="M295 370h210" stroke="url(#gold)" stroke-width="16"/>',
        '<path d="M310 510h180l-25-210H335Z" fill="none" stroke="url(#gold)" stroke-width="16"/><path d="M360 300v-45q40-50 80 0v45M300 510h200M345 550h110" fill="none" stroke="url(#gold)" stroke-width="15"/><path d="M400 335q-40 65 0 120 40-55 0-120Z" fill="url(#gem)"/>',
    ]
    name = html.escape(product["name"])
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 700" role="img" aria-label="Illustration of {name}">
<defs><radialGradient id="bg"><stop stop-color="{mid}"/><stop offset="1" stop-color="{bg}"/></radialGradient><linearGradient id="gold" x2="1" y2="1"><stop stop-color="{light}"/><stop offset=".5" stop-color="#cda66f"/><stop offset="1" stop-color="{light}"/></linearGradient><radialGradient id="gem"><stop stop-color="#fff8e6"/><stop offset=".3" stop-color="{light}"/><stop offset="1" stop-color="{mid}"/></radialGradient><linearGradient id="shade" x2="0" y2="1"><stop stop-color="{bg}" stop-opacity="0"/><stop offset="1" stop-color="{bg}" stop-opacity=".96"/></linearGradient></defs>
<rect width="800" height="700" fill="url(#bg)"/><g opacity=".55" fill="{light}"><circle cx="72" cy="85" r="2"/><circle cx="125" cy="194" r="1.5"/><circle cx="676" cy="103" r="2"/><circle cx="720" cy="269" r="1.5"/><circle cx="112" cy="480" r="2"/><circle cx="671" cy="529" r="2"/></g>
<circle cx="400" cy="365" r="253" fill="none" stroke="{light}" stroke-opacity=".25" stroke-width="2"/><circle cx="400" cy="365" r="217" fill="none" stroke="{light}" stroke-opacity=".33" stroke-width="2" stroke-dasharray="3 12"/><ellipse cx="400" cy="370" rx="288" ry="110" fill="none" stroke="{light}" stroke-opacity=".38" stroke-width="3" transform="rotate(-26 400 370)"/>
<g filter="none">{glyphs[shape]}</g><rect y="565" width="800" height="135" fill="url(#shade)"/><text x="400" y="621" text-anchor="middle" fill="#f7ebd6" font-family="Georgia,serif" font-size="30" letter-spacing="1">{name}</text><text x="400" y="657" text-anchor="middle" fill="{light}" font-family="Arial,sans-serif" font-size="16" letter-spacing="5">{product['id']} · UNIQUE 1/1</text></svg>'''
    filename = product["id"].lower() + ".svg"
    (OUT / filename).write_text(svg, encoding="utf-8")
    product["image"] = f"/assets/placeholders/{filename}"

for market, (bg, mid, light) in palettes.items():
    label = market.upper() + " ARTIFACT"
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 700" role="img" aria-label="Placeholder for a {market} artifact">
<defs><radialGradient id="bg"><stop stop-color="{mid}"/><stop offset="1" stop-color="{bg}"/></radialGradient><linearGradient id="metal" x2="1" y2="1"><stop stop-color="{light}"/><stop offset=".5" stop-color="#cda66f"/><stop offset="1" stop-color="{light}"/></linearGradient></defs>
<rect width="800" height="700" fill="url(#bg)"/><circle cx="400" cy="345" r="240" fill="none" stroke="{light}" stroke-opacity=".35" stroke-width="3"/><circle cx="400" cy="345" r="180" fill="none" stroke="{light}" stroke-opacity=".5" stroke-width="2" stroke-dasharray="4 12"/><ellipse cx="400" cy="345" rx="290" ry="90" fill="none" stroke="{light}" stroke-opacity=".55" stroke-width="4" transform="rotate(-25 400 345)"/><path d="M400 175 445 300 570 345 445 390 400 515 355 390 230 345 355 300Z" fill="url(#metal)"/><circle cx="400" cy="345" r="34" fill="{bg}" stroke="{light}" stroke-width="5"/><text x="400" y="630" text-anchor="middle" fill="#f7ebd6" font-family="Georgia,serif" font-size="29" letter-spacing="3">{label}</text><text x="400" y="660" text-anchor="middle" fill="{light}" font-family="Arial,sans-serif" font-size="14" letter-spacing="5">UNIQUE 1/1</text></svg>'''
    (OUT / (market + ".svg")).write_text(svg, encoding="utf-8")

DATA.write_text(json.dumps(products, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Created {len(products)} product SVGs and {len(palettes)} market fallbacks in {OUT}")
