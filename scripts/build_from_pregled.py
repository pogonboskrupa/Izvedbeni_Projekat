"""Gradi data/elaborat.json iz index.html repoa Pregled_po_odsjecima (RAW.odsjeci + RAW.vrste_by_key).
Upotreba: python3 -I scripts/build_from_pregled.py <putanja/index.html> data/elaborat.json
Sadrži samo zalihu po vrstama (m³/ha); broj stabala, prirast po vrstama, normale i cijene tamo ne postoje."""
import json, sys

src, out = sys.argv[1:3]
html = open(src, encoding="utf-8").read()
raw, _ = json.JSONDecoder().raw_decode(html[html.index("const RAW=") + len("const RAW="):])

odsjeci = []
for o in raw["odsjeci"]:
    kljuc = f'{o["gj"]}_{o["odjel"]}_{o["odsjek"]}'
    v = {}
    for r in raw["vrste_by_key"].get(kljuc, []):
        dc = [float(x) for x in r["dc"]]
        v[r["naziv"]] = [a + b for a, b in zip(v.get(r["naziv"], [0.0] * 7), dc)]
    odsjeci.append({"gjBr": int(o["gj_br"]), "gj": o["gj"], "odjel": str(o["odjel"]).lstrip("0") or "0",
                    "odsjek": int(o["odsjek"]), "povrsina": round(float(o["povrsina"]), 1), "gk": int(o["gazd_klasa"]),
                    "sklop": o["sklop"], "v": v, "n": {}})
json.dump({"odsjeci": odsjeci, "prirast": {}, "normale": {}}, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("odsjeka", len(odsjeci), "| bez zalihe po vrstama", sum(1 for o in odsjeci if not o["v"]))
