# Izvedbeni projekat

Web aplikacija za taksacione podatke i omjer sortimenata po odsjecima, sa štampom po obrascu.

**Repo je javan: podaci elaborata, cijene i projekti ne smiju se commitati.** Aplikacija ih učitava iz lokalnog fajla `elaborat.json` koji ostaje u pregledniku (IndexedDB); unos se čuva u localStorage.

## Korištenje
1. Otvori aplikaciju i izaberi `elaborat.json` (samo prvi put).
2. Izaberi GJ, odjel i odsjek. U tabu **Taksacioni podaci** izaberi izvor: *Iz elaborata* (automatski po izabranom odsjeku) ili *Ručni unos po ha* (m³/ha i kom/ha, preračun na površinu odsjeka). Zatim unesi doznaku, a u tabu **Omjer sortimenata** sortimente.
3. **Štampaj** ili **Preuzmi Word**.
4. Povremeno **Preuzmi kopiju unosa** (brisanje podataka preglednika briše i unos).

## Razvoj
```
npm ci
npm run typecheck
npm test
npm run build        # dist/
npx serve dist
```

`elaborat.json` pravi `scripts/build_data.py` (Python 3.10+, `openpyxl`, `pdftotext`):
```
python3 scripts/build_data.py <folder_inventure> <taksacija.xlsx> <cijene.json> elaborat.json
```

## Struktura
- `src/calc` čiste funkcije za račun
- `src/print` obrazac (model), Word i HTML prikaz
- `src/ui` kartice

## Objava
GitHub Actions testira i objavljuje na GitHub Pages (Settings → Pages → Source: GitHub Actions).
