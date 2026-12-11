"""Gradi data/elaborat.json iz CSV-ova u Pregled_po_odsjecima/.
Upotreba: python3 -I scripts/build_from_csv.py Pregled_po_odsjecima data/elaborat.json
Nema: normalnih zaliha, dozvoljenog intenziteta, cijena i prirasta po vrstama za klase 4000+ (samo ukupno)."""
import csv, json, sys, collections

src, out = sys.argv[1:3]
def rd(f): return list(csv.DictReader(open(f"{src}/{f}", encoding="utf-8-sig")))
def klase(r, pre, cols): return [float(r[f"{pre}_{c}"] or 0) for c in cols]
COLS = ["0_5", "6_10", "11_20", "21_30", "31_50", "51_80", "80p"]

odsjeci = {}
for r in rd("drvna_zaliha_odsjek_ukupno.csv"):
    odsjeci[r["JOIN_KEY"]] = {"gjBr": int(r["GJ_broj"]), "gj": r["GJ_naziv"], "odjel": r["Odjel"].lstrip("0") or "0",
        "odsjek": int(r["Odsjek"]), "povrsina": round(float(r["Povr_ha"]), 1), "gk": int(r["Gazd_Klasa"]),
        "sklop": float(r["Sklop_pct"]) if r["Sklop_pct"] else None, "v": {}, "n": {}}
miss = collections.Counter()
for f, pre, polje in (("drvna_zaliha_vrste.csv", "Vol", "v"), ("broj_stabala_vrste.csv", "Stab", "n")):
    for r in rd(f):
        o = odsjeci.get(r["JOIN_KEY"])
        if o is None: miss[f] += 1; continue
        o[polje][r["Naziv"]] = klase(r, pre, [c.replace("80p", "80p") for c in COLS])

prirast = collections.defaultdict(dict)
for f in ("prirast_1000_vrste.csv", "prirast_3000_vrste.csv"):
    for r in rd(f):
        prirast[f'{int(r["GJ_broj"])}|{r["Gazd_Klasa"]}'][r["Naziv"]] = klase(r, "Prirast", COLS)

json.dump({"odsjeci": list(odsjeci.values()), "prirast": prirast, "normale": {}}, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
L = list(odsjeci.values())
print("odsjeka", len(L), "| bez zalihe", sum(1 for o in L if not o["v"]), "| bez stabala", sum(1 for o in L if o["v"] and not o["n"]),
      "| bez prirasta", sum(1 for o in L if f'{o["gjBr"]}|{o["gk"]}' not in prirast), "| nespojeno", dict(miss))
