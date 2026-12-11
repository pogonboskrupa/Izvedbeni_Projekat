# Šumski inventar – CSV podaci za QGIS spajanje
**ŠPD „Unsko-Sanske Šume" d.o.o. Bosanska Krupa**  
Izvučeno iz PDF izvještaja: 7.5.2026.

---

## Pregled fajlova

| Fajl | Sadržaj | Redova | Ključ spajanja |
|------|---------|--------|----------------|
| `drvna_zaliha_odsjek_ukupno.csv` | Ukupna drvna zaliha po odsjeku | 2 349 | `JOIN_KEY` |
| `drvna_zaliha_vrste.csv` | Drvna zaliha po vrsti i odsjeku | 7 658 | `JOIN_KEY` |
| `broj_stabala_odsjek_ukupno.csv` | Ukupan broj stabala po odsjeku | 2 146 | `JOIN_KEY` |
| `broj_stabala_vrste.csv` | Broj stabala po vrsti i odsjeku | 7 230 | `JOIN_KEY` |
| `prirast_sve_gj_klasa_ukupno.csv` | Zapreminski prirast (1000+3000 klase) po GJ i Gazdinskoj klasi | 107 | `JOIN_KEY_GJ_GK` |
| `prirast_1000_vrste.csv` | Prirast po vrsti – prirodne šume | 278 | `JOIN_KEY_GJ_GK` |
| `prirast_3000_vrste.csv` | Prirast po vrsti – vještačke šume | 418 | `JOIN_KEY_GJ_GK` |

---

## Struktura ključeva spajanja

### `JOIN_KEY` — za drvnu zalihu i broj stabala

Format: `{GJ_broj}_{Odjel:03d}_{Odsjek:02d}`

Primjeri:
```
01_001_01  →  GJ 01 (PLJEŠEVICA), Odjel 1, Odsjek 1
02_013_04  →  GJ 02 (GATA),       Odjel 13, Odsjek 4
09_045_02  →  GJ 09 (RISOVAC KRUPA), Odjel 45, Odsjek 2
```

Ako QGIS sloj nema ovaj ključ, spojiti po **tri atributa zajedno**:
- `GJ_broj` ↔ atribut GJ broja u sloju
- `Odjel`   ↔ atribut broja odjela u sloju
- `Odsjek`  ↔ atribut broja odsjeka u sloju

### `JOIN_KEY_GJ_GK` — za prirast

Format: `{GJ_broj}_{Gazd_Klasa}`

Primjeri:
```
01_1202  →  GJ 01 (PLJEŠEVICA), Gazdinska klasa 1202
09_1202  →  GJ 09 (RISOVAC KRUPA), Gazdinska klasa 1202
```

> **Napomena:** Prirast je obračunat na nivou GJ × Gazdinska klasa (nije po odsjeku).  
> U QGIS-u, svaki odsjek dobija vrijednost prirasta koji odgovara njegovoj GJ i Gazdinskoj klasi.

---

## Gospodarske jedinice

| GJ_broj | GJ_naziv |
|---------|----------|
| 01 | PLJEŠEVICA |
| 02 | GATA |
| 03 | MUTNICA |
| 04 | KLADUŠNICA |
| 05 | GLINICA |
| 06 | GOMILA |
| 07 | BAŠTRA ĆORKOVAČA |
| 08 | VOJSKOVA |
| 09 | RISOVAC KRUPA |
| 10 | GRMEČ JASENICA |
| 11 | LJUTOČ KULEN VAKUF |
| 12 | RISOVAC BIHAĆ |

---

## Kolonama u CSV fajlovima

### `drvna_zaliha_odsjek_ukupno.csv`

| Kolona | Opis |
|--------|------|
| `SG_sifra` | Šumsko gazdinstvo (uvijek 01) |
| `GJ_broj` | Broj GJ (01–12) |
| `GJ_naziv` | Naziv GJ |
| `Odjel` | Broj odjela |
| `Odsjek` | Broj odsjeka (0 = nema odsjeka) |
| `Povr_ha` | Površina u ha |
| `Gazd_Klasa` | Gazdinska klasa |
| `Sklop_pct` | Sklop (%) |
| `JOIN_KEY` | Ključ spajanja |
| `Vol_0_5` … `Vol_80p` | Zapremina m³/ha po debljinskim klasama |
| `Vol_ukupno_m3ha` | Ukupna zapremina m³/ha |
| `Rel_greska` | Relativna greška (%) |

### `broj_stabala_odsjek_ukupno.csv`

| Kolona | Opis |
|--------|------|
| `Stab_0_5` … `Stab_80p` | Broj stabala/ha po debljinskim klasama |
| `Stab_ukupno` | Ukupan broj stabala/ha |
| `Temeljnica_m2ha` | Temeljnica m²/ha |

### `prirast_sve_gj_klasa_ukupno.csv`

| Kolona | Opis |
|--------|------|
| `Br_det_krugova` | Broj detaljnih krugova |
| `JOIN_KEY_GJ_GK` | Ključ spajanja |
| `Prirast_0_5` … `Prirast_80p` | Prirast m³/ha po debljinskim klasama |
| `Prirast_m3ha` | Ukupni prirast m³/ha |
| `Prirast_m3ukupno` | Ukupni prirast m³ (cijela GJ×klasa površina) |
| `Rel_greska` | Relativna greška (%) |

---

## Upute za spajanje u QGIS

### Metoda 1 — Table Join (brza)

Koristi se kada sloj već ima atribute koji odgovaraju `JOIN_KEY`.

1. `Layer Properties` → `Joins` → klik „+"
2. **Join layer**: učitani CSV
3. **Join field**: `JOIN_KEY`
4. **Target field**: odgovarajuće polje u vektorskom sloju (npr. `join_key`)
5. ✓ **Cache join layer in virtual memory**
6. OK → Apply

### Metoda 2 — Virtualni sloj / SQL

Ako ključevi nisu isti format, kreirajte virtualni sloj:

```sql
SELECT g.*, d.Vol_ukupno_m3ha, d.Sklop_pct, d.Gazd_Klasa,
       b.Stab_ukupno, b.Temeljnica_m2ha,
       p.Prirast_m3ha
FROM odsjeci_sloj g
LEFT JOIN drvna_zaliha_odsjek_ukupno d
  ON CAST(g.GJ AS TEXT) = d.GJ_broj
 AND CAST(g.Odjel AS TEXT) = CAST(d.Odjel AS TEXT)
 AND CAST(g.Odsjek AS TEXT) = CAST(d.Odsjek AS TEXT)
LEFT JOIN broj_stabala_odsjek_ukupno b
  ON CAST(g.GJ AS TEXT) = b.GJ_broj
 AND CAST(g.Odjel AS TEXT) = CAST(b.Odjel AS TEXT)
 AND CAST(g.Odsjek AS TEXT) = CAST(b.Odsjek AS TEXT)
LEFT JOIN prirast_sve_gj_klasa_ukupno p
  ON CAST(g.GJ AS TEXT) = p.GJ_broj
 AND CAST(g.GazdKlasa AS TEXT) = CAST(p.Gazd_Klasa AS TEXT)
```

> Prilagodite nazive polja (`g.GJ`, `g.Odjel`, `g.Odsjek`, `g.GazdKlasa`)
> prema stvarnim nazivima atributa u vašem QGIS sloju.

### Metoda 3 — QGIS MCP (preporučeno)

Učitajte CSV fajlove kao privremene slojeve bez geometrije, potom koristite
`Join attributes by field value` alat iz Processing Toolbox-a.

---

## Napomene

- Decimalni separator u CSV-u je **tačka** (`.`), ne zarez.
- Fajl kodiranje: **UTF-8 BOM** (podržava ć, š, đ, ž, č).
- Za odsjeke koji **nemaju odsjek** (samo odjel), `Odsjek = 0`.
- Debljinske klase su u cm: 0–5, 6–10, 11–20, 21–30, 31–50, 51–80, >80.
