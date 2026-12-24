# Verzije

## 2.4.0
- Cjenovnik po projektu: odjel ostaje na cjenovniku godine s kojom je započet, a novi vrijedi za odjele bez unosa. Godina se mijenja u kartici Cjenovnik; aplikacija objavljuje cjenovnike svih godina.
- Podsjetnik za kopiju: izlazi kad izmjene sedam dana nisu snimljene u kopiju. Ime kopije sadrži datum.
- Učitavanje kopije pita prije nego što zamijeni noviji unos, prima fajlove do 20 MB i više od 500 odjela.
- Ispravljeno: učitana kopija je zadržavala stare cijene i kad se objavljeni cjenovnik promijeni.

## 2.3.0
- Nova kartica „Vlake“: spisak vlaka s dužinama (ručno, lijepljenjem ili iz Word/Excel fajla), prosjek na najbližih 10 m, štampa i Word „Dužina traktorskih vlaka“ po uzorku.
- Prosječna dužina vlaka se sama prenosi u Kategorizaciju kao distanca privlačenja, posebno za svaku transportnu zonu; ručno upisana distanca ima prednost.
- Provjera projekata: dokument „Vlake“ se poredi i po obliku; uklonjeni lažni nalazi za broj stranice u zaglavlju, font i veličinu slova.

## 2.2.0
- Aplikacija se može instalirati (PWA) na računar i telefon i radi bez interneta, osim AI provjere. Uz internet se uvijek uzima najnovija verzija, a otvorena aplikacija javlja kad je izašla nova.

## 2.1.0
- Cjenovnik 2026 (odluka 011-3549-3/25) je ugrađen za sve korisnike: cijene sortimenata, sada i za hrast, jamsko drvo i TT, te usluge sječe, izvoza, iznosa i žičare po kategorijama. Troškovi u Kategorizaciji rade bez učitavanja fajla.
- Nova godina: dodaj `Pregled_po_odsjecima/CJENOVNIK_2027_KOMPLETAN.json` u istom obliku; pri objavi se uzima najnovija godina. Excel ili JSON se i dalje može učitati samo za sebe.

## 2.0.0
- Novi izgled: navigacija lijevo po grupama (Podaci, Dokumenti, Šifarnici), izbor odjela uvijek vidljiv gore, kvačica uz kartice koje su unesene, puna širina ekrana. „Pregled odjela“ pokazuje šta još nedostaje za projekat.
- Nova kartica „Kategorizacija“: bodovi i kategorije za sječu, izvoz i iznos do 4 transportne zone (traktor/animal/samarica ili žičara). Gustina doznake, srednje stablo i učešće trupaca se računaju iz doznake i omjera. Upis u Zapisnik (tačke 5 i 6), štampa i Word „Tabelarni prikaz elemenata“, troškovi sječe i izvoza po cjenovniku.
- Nova kartica „Gazdinske klase“: normalna zaliha, dozvoljeni intenzitet, šifarnik i poređenje sa stanjem odsjeka. Normale i dozvoljeni intenziteti su sad popunjeni i u Taksacionim podacima, a opis klase u Tekstualnom dijelu.
- Cjenovnik se učitava iz Excel fajla: prvo se pokažu razlike, pa se cijene primijene. Fajl ostaje samo u pregledniku.
- Ispravke: slova zapisana kao brojni entiteti u Excel/Word fajlovima, nazivi listova čiji redoslijed ne prati fajlove, širine ćelija ispod spojenih redova u Wordu.

## 1.19.0
- Provjera projekata čita i stare formate .xls i .doc (biblioteka cfb; xls = BIFF8, doc = Word 97 tekst).
- Novi dokumenti kompleta: Kategorizacija (sječa, izvoz traktorom, iznos samaricom, izvoz animalom): bodovi po elementima prema tabelama bodovanja, zbir bodova i kategorija I–V; Tabelarni prikaz elemenata (izvoz/iznos) se poredi sa vlastitim zbirom i s kategorizacijom; kategorije iz zapisnika (tačke 5 i 6) se porede s kategorizacijom.

## 1.18.2
- Vlake: prosječna dužina se zaokružuje na najbliže 10 m (304 → 300, 306 → 310); navedena vrijednost djeljiva sa 10 mora biti jednaka zaokruženom prosjeku, inače greška.

## 1.18.1
- Vlake prema stvarnom uzorku: čita se rečenica „Prosječna dužina vlaka iznosi: 350 metara.“; zaokružen prosjek (do 5 m razlike kad je navedena vrijednost djeljiva sa 5) se ne prijavljuje kao greška.

## 1.18.0
- Provjera projekata: dokument „Vlake“ (spisak svih vlaka s dužinama) je dio kompleta. Provjerava se da je prosječna dužina vlake = zbir dužina u metrima / broj vlaka, zatim ukupna dužina, navedeni broj vlaka, dužine ≤ 0, duplikati i moguća jedinica km. Ispravljeno čitanje praznih ćelija („ | | “) u tabelama.

## 1.17.0
- „Istorija“ je preimenovana u „Historija pregleda“. Svaka provjera (računska, AI ili obje) se bilježi s vremenom, prepoznatim projektom (odjel i G.J. iz sadržaja dokumenata, a ako ih nema, iz aplikacije), načinom i modelom, popisom fajlova s vrstom, brojem grešaka i upozorenja, nalazima i AI tekstom. Filter, brisanje pojedinog zapisa ili svega; čuva se zadnjih 25.

## 1.16.0
- Provjera projekata: detaljno poređenje Omjera sortimenata (Word ili Excel list „ODJEL“) s omjerom iz aplikacije: odjel, tabele po grupama (četinari, bukva, plemeniti, hrast), svaki sortiment i zbir po količini, procenti, zbirovi kategorija, iskorištenje/otpadak/ukupna masa, redovi koji nedostaju ili su viška.

## 1.15.0
- Provjera projekata: AI provjera se može preuzeti u Wordu (Arial 12). Komplet projekta: naslovnica, rješenje, odluka, tekstualni dio, taksacioni podaci, omjer sortimenata, prijava sječe, zapisnik; prepoznavanje tolerira varijante naziva („Omjer“, „Omjer sort.“, „Omjer sortimenata“, „Taks.“…). Naslovnica, rješenje i odluka se lagano provjeravaju. AI dobiva popis vrsta dokumenata i oznaku vrste uz svaki fajl.

## 1.14.0
- Provjera projekata: novi podtab „Analiza“ (greške, upozorenja, preporuke, komplet dokumentacije, AI analiza) i preuzimanje u Wordu (Arial 12, bez boja).

## 1.13.0
- Provjera projekata: odluka je dio dokumentacije. Novi panel „Komplet dokumentacije“ (odluka, tekstualni dio, taksacioni podaci, omjer, prijava, zapisnik) pokazuje šta je dodano; svaki fajl dobija oznaku prepoznate vrste. Odluka se provjerava lagano (odjel, GJ, neispunjena polja, datum) i ne poredi se s oblikom dokumenta.

## 1.12.1
- Provjera projekata: gore „Provjera fajlova“ (upload + dugmad), ispod nalazi po fajlovima — svaki fajl je kartica jedna ispod druge s nalazima odmah ispod njega, brojačem grešaka/upozorenja i dugmetom Ukloni.

## 1.12.0
- Provjera projekata: širi prikaz (do 1900 px), dvije kolone (fajlovi i akcije lijevo, rezultati desno), kartice sa brojem nalaza (klik filtrira greške/upozorenja), nalazi po dokumentu u karticama jedna pored druge, veći AI rezultat.

## 1.11.3
- Gemini: zadani model gemini-3.5-flash-lite (2.5 više nije dostupan novim korisnicima); naziv modela se može ručno upisati; stari 2.x model u postavkama se zamjenjuje zadanim.

## 1.11.2
- Gemini ključ se više ne provjerava po prefiksu „AIza“ (novi ključevi ga nemaju); provjerava se samo oblik.

## 1.11.1
- Omjer sortimenata: kod lišćara je škart = „Gule“ (uklonjen poseban red „Sitno tehničko“); četinari zadržavaju „Škart“.

## 1.11.0
- Provjera projekata: dodan Gemini (Google) kao drugi AI davatelj; poseban API ključ i model, izbor davatelja u podtabu „API ključ“. CSP dozvoljava generativelanguage.googleapis.com.

## 1.10.3
- Tekstualni dio prema novom uzorku (odjel 44/1): odjel bez odsjeka piše „i nema odsjeka“, a riječ „odsjek 00“ se uvijek zadržava (naslovi, opis, doznaka, tabela GK/površina).
- Prijava sječe prema novom uzorku: intenziteti sa znakom „%“, ukupno 5 redova u tabeli.

## 1.10.2
- Zapisnik prema uzorku: zaglavlje „Revizija:/0“ i „Stranica:/N od M“ u dva reda; tabela mase bez stalnog reda „Smrča“ (samo kad ima mase) i s rezervnim praznim redovima u lišćarima.

## 1.10.1
- Jasna poruka kad API račun nema kredita.

## 1.10
- Provjera projekata poredi oblik Word fajlova s dokumentima koje aplikacija pravi (prijava, zapisnik, omjer, taksacija, tekstualni dio): format i margine stranice, zaglavlje i logo, font, tabele (broj i širina kolona), stalni tekstovi i njihov redoslijed, boje.

## 1.9.2
- Omjer sortimenata redizajniran: zaglavlje odsjeka, kartice sažetka (doznaka, iskorištenje, otpadak, prihod, vrijednost na panju) koje se ažuriraju pri unosu, numerisane sekcije, istaknuti naslovi grupa.

## 1.9.1
- Taksacioni podaci redizajniran: istaknuto zaglavlje odsjeka (odjel, odsjek, GJ, GK, površina, sklop, izvor, prirast), numerisane sekcije, istaknuta zaglavlja tabela i kartice sažetka. Izbor GJ/odjela/odsjeka je istaknut u svim tabovima.

## 1.9
- Provjera projekata redizajnirana: podtabovi Provjera, Pravila, API ključ, Istorija. Ugrađene računske provjere (zbirovi tabela, m³/ha i stabla/ha, procenti, intenzitet, štete 3 %, površine i GK, ostaci iz drugog odjela/GJ, upoređivanje s aplikacijom) rade bez AI-ja i šalju se AI-ju kao već pronađeno. API ključ ima dugme Sačuvaj i Obriši.

## 1.8.1
- Taksacioni podaci: doznaka vrste koje nema u stanju pred sječu daje jasno upozorenje; poslije sječe je 0, a ćelije (i intenzitet, normale) su obojene samo na ekranu, nikad u štampi.
- Provjera projekata: prevlačenje fajlova i popis s uklanjanjem, uključivanje/isključivanje pravila, prekid provjere, istorija zadnjih 5 provjera.
- Admin: hint za šifru.

## 1.8
- Admin (šifra u Postavke > Admin) otključava tab Provjera projekata: ubaciš .docx/.xlsx fajlove, AI (Claude API, tvoj ključ u pregledniku) traži greške prema tvojim postepeno dodavanim pravilima i podacima odjela iz aplikacije.

## 1.7
- Postavke: dugme „Preuzmi postavke.json“. Fajl ubačen u repo kao data/postavke.json učitava se svima automatski (izmjene u pojedinom pregledniku imaju prednost).

## 1.6
- Hrast (kitnjak, lužnjak) je posebna grupa u Omjeru sortimenata: vrsta se dodaje u Taksacionim podacima (doznaka), a kartica, štampa omjera (tabela i prihod) i zapisnik ga prikazuju posebno samo kad ga ima. Cijene hrasta se upisuju u Cjenovniku.

## 1.5.2
- Omjer sortimenata: uklonjena napomena o doznaci i otpatku.

## 1.5.1
- Odjel s jednim odsjekom: Tekstualni dio piše samo o odjelu (bez riječi odsjek i oznake odsjeka). Upozorenje u Prijavi, Zapisniku, Omjeru i Tekstualnom dijelu ako odsjek sa zalihom nema unesenu doznaku ili omjer.

## 1.5
- Postavke: podtabovi (Gazdinske klase, Sistemi gazdovanja). Gazdinske klase: pretraga i filter klasa bez opisa. Sistemi: lista lijevo, široki uređivač desno, brojač paragrafa i pregled koje klase koriste sistem.

## 1.4.2
- Ispravke: troškovi u omjeru čitaju brojeve kao ostala polja (npr. 12.5 više nije 125); površina 0 u sigurnosnoj kopiji se ignoriše; tekstualni dio ne dijeli nulom.

## 1.4.1
- Postavke: sekcija Sistemi gazdovanja (opis tehnike, princip doznake), vezana za gazdinsku klasu i ispisana u Tekstualnom dijelu. Sigurnosna kopija više ne skraćuje duge tekstove.

## 1.4
- Novi tab Postavke, sekcija Gazdinske klase: opis se upiše jednom po klasi i sam ulazi u Tekstualni dio.

## 1.3.3
- Nakon objave se uvijek učitava nova verzija (skripta i stil imaju oznaku gradnje).

## 1.3.2
- Omjer sortimenata: sve stavke su po defaultu rasklopljene.

## 1.3.1
- Štampa: uklonjeno zaglavlje i podnožje koje preglednik sam dodaje (datum, naslov, link, broj stranice).

## 1.3
- Novi tab Tekstualni dio: popunjava originalni Word uzorak (odjel 5/2). Iz podataka se računaju brojevi stabala, mase, razredi, intenziteti i dozvoljene štete; ostale stavke se uređuju u listi „Stavke koje se moraju promijeniti“.

## 1.2
- Štampa i Word bliže uzorcima: veličine slova (11 pt, tabela prijave 8,5 pt), zaglavlje s logom, visine redova i širine kolona.
- Aplikacija pamti zadnji otvoreni tab.

## 1.1
- Taksacioni podaci: izbor izvora (iz elaborata ili ručni unos po ha), poslije sječe nikad ispod 0 (obojena ćelija), tabela ukupno doznačene mase.
- Novi tabovi: Prijava sječe i Zapisnik, s Word i štampom po uzorcima.
- Omjer sortimenata: štampa za odjel po uzorku (omjer, formiranje prihoda, rekapitulacija troškova).
- Štampa bez boja.
- Elaborat i cjenovnik se učitavaju automatski.
