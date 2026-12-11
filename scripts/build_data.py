"""Gradi src/data.json iz izvornih tabela elaborata. Upotreba: python3 -I build_data.py <inventura_dir> <taksacija.xlsx> <cijene.json> <out.json>

Izlaz sadrži podatke preduzeća i ne smije u javni repo."""
import json, re, sys, collections, subprocess
import openpyxl

inv, tak, cijene, out = sys.argv[1:5]
mismatch = []

def num(v):
    if v is None or v == "": return 0.0
    return float(str(v).replace(",", "."))

def key(gj, odjel, odsjek, povrsina):
    return (gj, str(odjel).lstrip("0"), int(num(odsjek)), round(num(povrsina), 1))

odsjeci = {}
for r in openpyxl.load_workbook(f"{inv}/Unsko_5GJ_drvna_zaliha.xlsx", read_only=True)["Zaliha_po_vrstama"].iter_rows(min_row=2, values_only=True):
    if not r[1]: continue
    k = key(r[1], r[2], r[4], r[5])
    o = odsjeci.setdefault(k, {"gjBr": int(r[0]), "gj": r[1], "odjel": k[1], "odsjek": k[2], "povrsina": k[3], "gk": int(r[6]), "sklop": r[7], "v": {}, "n": {}})
    if r[9] is not None:
        o["v"][r[10]] = [num(x) for x in r[13:20]]

# Tabela stabala vodi odjel bez sufiksa (104 umjesto 104/2), zato spajamo po osnovnom broju, odsjeku, površini i GK
index = collections.defaultdict(list)
for o in odsjeci.values():
    index[(o["gj"], o["odjel"].split("/")[0], o["odsjek"], o["povrsina"], o["gk"])].append(o)
unmatched, ambiguous = set(), set()
wb = openpyxl.load_workbook(f"{inv}/unsko_stabala.xlsx", read_only=True)
for ws in wb.worksheets[1:]:
    for r in ws.iter_rows(min_row=4, values_only=True):
        if not r[0] or r[5] is None: continue
        k = (ws.title, str(r[0]).lstrip("0").split("/")[0], int(num(r[1])), round(num(r[2]), 1), int(num(r[3])))
        hits = index.get(k, [])
        if len(hits) == 1: hits[0]["n"][r[6]] = [num(x) for x in r[8:15]]
        elif hits: ambiguous.add(k)
        else: unmatched.add(k)

# Prirast po vrsti iz PDF izvještaja (1000, 3000 i 4000 klase)
prirast = collections.defaultdict(dict)
for t in ("1000", "3000", "4000"):
    text = subprocess.run(["pdftotext", "-layout", f"{inv}/UnskoZap.prirast {t}.pdf", "-"], capture_output=True, text=True, check=True).stdout
    cur = None
    for line in text.splitlines():
        head = re.search(r"Gosp\. Jed\.:\s*(\d+).*Gazd\. klasa:\s*(\d{4})", line)
        if head: cur = f"{int(head[1])}|{head[2]}"; continue
        row = re.match(r"\s*(\d{3})\s+(\D+?)\s{2,}((?:[\d.]+,\d+\s+){8})", line)
        if row and cur:
            prirast[cur][row[2].strip()] = [float(x.replace(".", "").replace(",", ".")) for x in row[3].split()[:7]]

# Kontrola parsiranja: PDF za 1000 klase mora se slagati s Excel exportom
for r in openpyxl.load_workbook(f"{inv}/UnskoZap_prirast_GK.xlsx", read_only=True)["Prirast po vrsti drveta"].iter_rows(min_row=2, values_only=True):
    if not r[0] or not r[5] or not isinstance(r[1], int): continue
    got = prirast.get(f"{int(str(r[0]).split()[0])}|{r[1]}", {}).get(r[5])
    if got is None or any(abs(g - num(x)) > 0.011 for g, x in zip(got, r[6:13])): mismatch.append((r[0], r[1], r[5]))

# Normalne zalihe po debljinskim klasama i dozvoljeni intenzitet (list NORMALE UNSKO)
ws = openpyxl.load_workbook(tak, data_only=True)["NORMALE UNSKO"]
GROUPS = {"jela": "JELA", "smrča": "SMRČA", "bukva": "BUKVA", "pl. lišćari": "PLEMENITI LIŠĆARI", "ost. lišćari": "OSTALI LIŠĆARI"}
normale = {}
for row in ws.iter_rows():
    for c in row:
        if str(c.value).strip() != "Vrsta drveća": continue
        R, C = c.row, c.column
        heads = [str(ws.cell(R, C + i).value).strip() for i in range(3, 9)]
        if heads[1] != "11-20": continue
        gk = None
        for rr in range(max(1, R - 4), R):
            for cc in range(C, C + 10):
                m = re.match(r"\s*GK\s*(\d{4})", str(ws.cell(rr, cc).value))
                if m: gk = int(m.group(1))
        if gk is None: continue
        vrste = {}
        for rr in range(R + 1, R + 10):
            name = GROUPS.get(str(ws.cell(rr, C).value).strip().lower())
            if name:
                vals = [0.0] + [num(ws.cell(rr, C + i).value) for i in range(3, 9)]
                if any(vals): vrste[name] = vals
        intenzitet = {}
        for rr in range(max(1, R - 4), R):
            for cc in range(C, C + 14):
                lab = str(ws.cell(rr, cc).value).strip()
                if lab in ("Č%", "L%") and num(ws.cell(rr, cc + 1).value) > 0: intenzitet[lab[0]] = num(ws.cell(rr, cc + 1).value)  # 0 u izvoru = nije popunjeno
        if vrste: normale[str(gk)] = {"vrste": vrste, "intenzitet": intenzitet}

data = {"odsjeci": list(odsjeci.values()), "prirast": prirast, "normale": normale, "cjenovnik": json.load(open(cijene))}
json.dump(data, open(out, "w"), ensure_ascii=False, separators=(",", ":"))

dups = collections.Counter((k[0], k[1], k[2]) for k in odsjeci)
gks = collections.Counter(o["gk"] for o in odsjeci.values())
print("odsjeka", len(odsjeci), "| bez broja stabala", sum(1 for o in odsjeci.values() if o["v"] and not o["n"]), "| nespojenih odsjeka stabala", len(unmatched), "| dvosmislenih", len(ambiguous))
print("prirast PDF vs XLSX neslaganja:", len(mismatch), mismatch[:5])
print("isti GJ/odjel/odsjek s razlicitom povrsinom:", sum(1 for v in dups.values() if v > 1))
print("normale GK:", sorted(normale), "\npokriveno odsjeka:", sum(n for g, n in gks.items() if str(g) in normale), "od", len(odsjeci))
print("prirast pokriven:", sum(1 for o in odsjeci.values() if f"{o['gjBr']}|{o['gk']}" in prirast))
print("normala 1116", normale.get("1116"))
