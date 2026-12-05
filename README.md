# HUB3A – PDF417 generator

Web-aplikacija za unos podataka platitelja, primatelja i plaćanja te generiranje PDF417 barkoda za hrvatski nalog za plaćanje HUB 3A.

**Trenutačna verzija: 2.4.22.** Prvi korak s podacima o platitelju u cijelosti je neobvezan. Poštanski autocomplete koristi `brojPu` i `nazivPu` kao izričitu vezu između naselja i odredišnog ureda; naziv naselja nikada se ne koristi kao zamjenski naziv poštanskog ureda. Zasebni službeni popis poštanskih ureda primarni je izvor prijedloga poštanskog broja; eksplicitne veze `postalOffice` / `nazivPu` iz šifrarnika naselja služe kao dopuna za nedostajuće brojeve.

Projekt sadrži dvije inačice aplikacije:

- **React/Vite inačicu** u direktoriju `src/`, namijenjenu razvoju i proširivanju aplikacije.
- **Samostalnu statičku inačicu** u direktoriju `site/`, namijenjenu izravnoj objavi na GitHub Pagesu bez instaliranja npm paketa i bez postupka izgradnje na računalu koje služi za objavu.

Uobičajeni rad aplikacije odvija se lokalno u pregledniku. Uneseni podaci ne šalju se na poslužitelj niti se za generiranje barkoda pozivaju vanjski API-ji ili CDN-ovi.

---

## Sadržaj

- [Mogućnosti](#mogućnosti)
- [Kako se aplikacija koristi](#kako-se-aplikacija-koristi)
- [Validacija i pravila HUB 3A](#validacija-i-pravila-hub-3a)
- [Generirani HUB3A zapis](#generirani-hub3a-zapis)
- [Šifrarnici i ograničenja podataka](#šifrarnici-i-ograničenja-podataka)
- [Objava na GitHub Pages](#objava-na-github-pages)
- [Lokalni razvoj React inačice](#lokalni-razvoj-react-inačice)
- [Struktura projekta](#struktura-projekta)
- [Testiranje](#testiranje)
- [Poznate granice i odgovornost za podatke](#poznate-granice-i-odgovornost-za-podatke)
- [Izvori i specifikacije](#izvori-i-specifikacije)
- [Licencije](#licencije)

---

## Mogućnosti

- Trokoračni obrazac u kojem su sva polja platitelja neobvezna, dok su podaci primatelja i plaćanja obvezni prema pravilima obrasca.
- Responzivno sučelje za mobilne uređaje, tablete i stolna računala, s kompaktnim zaglavljem, ograničenjem horizontalnog prelijevanja i prilagodbom mobilnoj tipkovnici.
- Lokalni prijedlozi za poštanske brojeve, mjesta, šifre namjene i modele poziva na broj; za ta su polja isključeni izvorni prijedlozi preglednika (`autocomplete="off"`) kako se ne bi preklapali s prilagođenim izbornicima.
- Povezivanje poštanskog broja i mjesta te provjera poznatih kombinacija iz ugrađenog šifrarnika.
- Provjera hrvatskog IBAN-a algoritmom MOD 97-10.
- Prepoznavanje banke iz sedmeroznamenkastog vodećeg broja (VBDI) unutar IBAN-a.
- Provjera modela i poziva na broj, uključujući dopušten broj dijelova, njihove duljine i kontrolne znamenke.
- Fiksna valuta `EUR`, bez mogućnosti promjene.
- Pretvorba iznosa u cente bez pogrešaka zbog binarne aritmetike pomičnog zareza.
- Generiranje 14-rednog HUB3A zapisa i PDF417 barkoda.
- Preuzimanje barkoda kao PNG slike, kopiranje tekstualnog HUB3A zapisa i ispis.
- Lokalni šifrarnici i biblioteke; aplikacija za redoviti rad ne ovisi o dostupnosti vanjskih servisa.

## Kako se aplikacija koristi

Obrazac je podijeljen u tri koraka:

1. **Platitelj** – neobvezni ime i prezime ili naziv, adresa, poštanski broj i mjesto. Korak se može preskočiti bez unosa ijednog podatka. Navigacija iznad obrasca dopušta izravan pristup svakom sljedećem koraku čim su svi prethodni koraci valjani; pri pokušaju preskakanja nevaljanog koraka aplikacija otvara prvi korak s pogreškom i fokusira nevaljano polje. Ako se pojedino polje platitelja ispuni, njegova se duljina, format i međusobna usklađenost unesenih poštanskih podataka provjeravaju.
2. **Primatelj** – ime i prezime ili naziv, adresa, poštanski broj i mjesto te IBAN primatelja.
3. **Plaćanje** – iznos, valuta, šifra namjene, model i poziv na broj te opis plaćanja.

Polja poštanskog broja i mjesta nude odvojene lokalne prijedloge. Unos `10000` prikazuje `10000 — Zagreb`, a unos `20207` prikazuje `20207 — Mlini`; time se sprječava da više naselja istog odredišnog ureda zauzme cijeli popis prijedloga. Pretraga tolerira i jedan slučajno izostavljen znak nule: upit `2027` rangira `20207 — Mlini` ispred običnih prefiksnih rezultata, ali ih ne uklanja. U polju mjesta unos `Mlini` prikazuje `Mlini — 20207`, pri čemu točno podudaranje ima prednost. Autocomplete poštanskog broja koristi isključivo naziv odredišnog ureda iz polja `nazivPu`. Naziv naselja (`naselje`) ne može postati naziv ureda samo zato što je prvo ili jedino naselje pronađeno za taj broj. Primjerice, `48306` prikazuje `48306 — Sokolovac`; `Grdak` ostaje zasebno naselje koje se nudi u polju mjesta. Zasebni službeni imenik poštanskih ureda ima prednost pri određivanju naziva ureda. Eksplicitno polje `postalOffice` iz šifrarnika naselja dopunjava samo brojeve koji nedostaju u imeniku. Stariji zapisi koji sadrže samo `postalCode` i `city` nisu dovoljni za izgradnju potpunog popisa poštanskih ureda. Odabirom jednoznačnog poznatog poštanskog broja automatski se popunjava pripadajući naziv odredišnog ureda. Ako mjesto ima više evidentiranih poštanskih brojeva, aplikacija ne odabire proizvoljno jedan, nego traži da korisnik odabere odgovarajući broj.

Nakon unosa IBAN-a aplikacija provjerava njegovu strukturu i kontrolne znamenke. Kada je IBAN valjan i vodeći broj postoji u lokalnom šifrarniku, prikazuje prepoznatu banku i njezin VBDI.

U posljednjem koraku korisnik unosi podatke o plaćanju. Polje valute prikazuje fiksnu vrijednost `EUR`. Gumb za generiranje prikazan je u trećem koraku; generiranje se izvršava tek kada svi obvezni podaci i sva pravila validacije prođu provjeru.

Nakon generiranja prikazuje se PDF417 barkod. Dostupne su akcije **Preuzmi PNG**, **Kopiraj HUB3A zapis** i **Ispis**. Moguće je prikazati i sirovi tekstualni zapis radi kontrole ili daljnje obrade.

## Validacija i pravila HUB 3A

Validacija se provodi u pregledniku prije generiranja zapisa. Osnovna logika nalazi se u `src/lib/validation.js` i `src/lib/payment-models.js`; statička inačica koristi njihove kopije u `site/lib/`.

### Platitelj i primatelj

Tekstualna polja primatelja provjeravaju se prema ograničenjima HUB3A formata, dopuštenim znakovima i duljinama. Sva polja platitelja neobvezna su: mogu ostati prazna, ali ako korisnik unese vrijednost, ona se provjerava prema istim pravilima duljine i dopuštenih znakova. Poštanski broj i mjesto platitelja također mogu ostati oba prazna; ako se unese samo jedan podatak, provjerava se samostalno, a ako se unesu oba, provjerava se njihova poznata međusobna veza. U aplikaciji su definirana sljedeća ograničenja:

| Podatak | Najveća duljina |
|---|---:|
| Ime i prezime / naziv platitelja | 30 znakova |
| Adresa platitelja | 27 znakova |
| Ime i prezime / naziv primatelja | 25 znakova |
| Adresa primatelja | 25 znakova |
| Poštanski broj i mjesto zajedno | 27 znakova |
| Opis plaćanja | 35 znakova |

Poštanski broj mora imati pet znamenaka. Aplikacija provjerava usklađenost poznatog poštanskog broja i mjesta prema ugrađenom šifrarniku. Budući da početni šifrarnik nije potpun, kombinacije koje nisu u njemu ne mogu se uvijek neovisno potvrditi.

### IBAN i banka

Prihvaća se hrvatski IBAN oblika `HR` i 19 znamenaka, ukupno 21 znak. Razmaci se mogu unijeti radi čitljivosti; prije provjere uklanjaju se.

Kontrolne znamenke provjeravaju se algoritmom MOD 97-10. Nakon toga se iz IBAN-a izdvaja sedmeroznamenkasti VBDI i traži u lokalnom šifrarniku banaka.

Primjer strukture hrvatskog IBAN-a:

```text
HRkk BBBBBBB AAAAAAAAAA
│ │  │       └─ broj računa
│ │  └───────── vodeći broj banke (VBDI)
│ └──────────── kontrolne znamenke
└────────────── oznaka države
```

Prepoznavanje banke informativna je funkcija. Nepostojanje VBDI-ja u lokalnom popisu ne znači samo po sebi da je IBAN nevaljan; aplikacija tada prikazuje obavijest da banka nije prepoznata.

### Iznos i valuta

Iznos mora biti veći od nule i može imati najviše dvije decimale. Parser prihvaća uobičajene zapise, primjerice:

```text
125,50
125.50
1.234,56
1,234.56
```

Iznos se pretvara u cente kao tekstualni niz fiksne duljine od 15 znamenaka. Time se izbjegavaju pogreške koje mogu nastati pri računanju s decimalnim brojevima tipa `Number`.

Valuta HUB 3A obrasca u ovoj aplikaciji fiksna je na `EUR`. Polje je nepromjenjivo, a validacijski sloj odbija svaku drugu ili praznu vrijednost. Ograničenje nije zamjena za opći ISO 4217 šifrarnik, nego proizlazi iz upute za popunjavanje konkretnog HUB 3/HUB 3A obrasca u eurima.

### Šifra namjene

Šifra namjene četveroslovna je oznaka iz lokalnog popisa ISO 20022 šifri. Polje nudi prijedloge, a validacija odbija šifru koja nije u ugrađenom popisu. Ako se polje ostavi praznim, pri sastavljanju zapisa koristi se zadana šifra `COST`.

Šifra namjene **nije** VBDI banke. Banka se prepoznaje zasebno iz IBAN-a primatelja.

### Model i poziv na broj

Aplikacija nudi opće modele `HR00`–`HR18` i `HR99`. Model određuje pravila za poziv na broj: broj dijelova, dopuštene duljine, njihovo povezivanje i kontrolne znamenke.

Primjeri:

| Model | Osnovno pravilo u aplikaciji |
|---|---|
| `HR00` | Jedan do tri numerička dijela; bez provjere kontrolne znamenke. |
| `HR01` | Jedna kontrolna znamenka za spojeni sadržaj. |
| `HR12` | Prvi dio mora biti JMBG od 13 znamenaka s odgovarajućom kontrolom. |
| `HR15` | Dva dijela fiksnih duljina 8 i 11 znamenaka, uz kontrolu svakog dijela. |
| `HR16` | Točno tri dijela duljina 5, 4 i 8 znamenaka. |
| `HR17` | Prvi dio provjerava se algoritmom ISO 7064 MOD 11,10. |
| `HR18` | Prvi dio provjerava se algoritmom MOD11P7. |
| `HR99` | Poziv na broj mora biti prazan; pripadajuće polje u sučelju je onemogućeno. |

Poziv na broj upisuje se znamenkama, a njegovi dijelovi odvajaju se crticom. Ukupan tekst može imati najviše 22 znaka i najviše tri dijela, uz dodatna ograničenja konkretnog modela. Neispravan poziv na broj ili kombinacija modela i poziva blokira generiranje.

Ova implementacija namjerno ne nudi posebne modele koji su namijenjeni određenim proračunskim prihodima, postupcima FINA-e ili pravilima pojedine banke kao da su univerzalni modeli. Za takve slučajeve potrebno je provjeriti uputu primatelja i mjerodavni HUB/FINA dokument.

## Generirani HUB3A zapis

Aplikacija sastavlja tekstualni zapis od 14 redaka, prema redoslijedu HUB3A strukture:

| Redak | Sadržaj |
|---:|---|
| 1 | Identifikator formata `HRVHUB30` |
| 2 | Valuta (`EUR`) |
| 3 | Iznos u centima, popunjen nulama na 15 znamenaka |
| 4 | Ime i prezime / naziv platitelja |
| 5 | Adresa platitelja |
| 6 | Poštanski broj i mjesto platitelja |
| 7 | Ime i prezime / naziv primatelja |
| 8 | Adresa primatelja |
| 9 | Poštanski broj i mjesto primatelja |
| 10 | IBAN primatelja |
| 11 | Model poziva na broj |
| 12 | Poziv na broj |
| 13 | Šifra namjene |
| 14 | Opis plaćanja |

Zapis se pretvara u PDF417 barkod. Biblioteka za PDF417 i njezine pomoćne datoteke uključene su lokalno u projekt; ne učitavaju se s CDN-a.

**Primjer dijela zapisa** – ilustracija redoslijeda, a ne potpuni nalog za stvarno plaćanje:

```text
HRVHUB30
EUR
000000000012550
IME I PREZIME
ULICA 1
10000 ZAGREB
NAZIV PRIMATELJA
ULICA 2
21000 SPLIT
HR... (ovdje je cijeli valjani IBAN)
HR00
12345-67890
COST
PRIMJER PLAĆANJA
```

Za stvarni barkod aplikacija zahtijeva potpun i valjan IBAN te sve ostale obvezne podatke. Primjer iznad namjerno sadrži skraćeni IBAN i zato nije moguće generirati barkod iz doslovno prikazanih podataka.

## Šifrarnici i ograničenja podataka

Šifrarnici su lokalne datoteke u `src/data/`, a statičko izdanje dobiva njihove podatke u `site/data.js` i dodatnim modulima u `site/data/`.

### Poštanski brojevi i mjesta

Projekt koristi dva odvojena skupa podataka Hrvatske pošte:

- `src/data/postal-places.json` – zapisi naselja i pripadajućeg odredišnog ureda. Svaki zapis povezuje `naselje`, `brojPu` i `nazivPu` (u aplikaciji `city`, `postalCode` i `postalOffice`).
- `src/data/postal-offices.json` – zaseban imenik poštanskih ureda s njihovim brojevima i lokacijama. Taj je skup dopunski i može sadržavati više poslovnica s istim poštanskim brojem.

Autocomplete polja **Poštanski broj** koristi zasebni službeni imenik `postal-offices.json` kao primarni izvor naziva ureda. Primarni XML naselja zatim dopunjava samo nedostajuće brojeve, ali isključivo kada sadrži izričito polje `nazivPu`; naziv naselja nikada se ne koristi kao zamjena za naziv ureda. To je važno jer `Grdak` može biti naselje koje pripada uredu `48306 — Sokolovac`, ali nije naziv tog ureda. Stariji šifrarnik naselja koji sadrži samo `postalCode` + `city` nije dovoljan za potpuno polje poštanskih brojeva i zahtijeva osvježavanje službenog XML-a. Primjerice, `10000` prikazuje `10000 — Zagreb`, a `20207` prikazuje `20207 — Mlini`, umjesto popisa okolnih sela. Ako se u brojčanom upitu slučajno izostavi nula, aplikacija može ponuditi i jednoznamenkasto približno podudaranje, primjerice `2027` → `20207`, niže rangirano od točnog ili početnog podudaranja.

Autocomplete polja **Mjesto / grad** zasebno pretražuje stvarna naselja. Unos `Mlini` zato prikazuje `Mlini — 20207`; takav je prikaz ispravan za polje mjesta, dok polje poštanskog broja prikazuje odredišni ured. Točno podudaranje naziva mjesta ima prednost pred duljim djelomičnim podudaranjima. Odabir poštanskog broja automatski popunjava pripadajući naziv odredišnog ureda, a ručni unos mjesta koje još nije u lokalnom skupu ostaje dopušten.

Početni ZIP sadrži mali demonstracijski skup (60 zapisa u svakom JSON-u), a ne potpunu bazu Hrvatske pošte. Za potpun autocomplete potreban je primarni XML `Naselje i odredišni poštanski ured`; zasebni imenik `Poštanski ured` je dopunski. Instalirajte razvojne ovisnosti i pokrenite uvoz:

```bash
npm install --include=dev
npm run postal:refresh
npm run pages:sync
npm test
```

Skripta obvezno preuzima primarni izvor:

- `https://www.posta.hr/mjestaRh.aspx?vrsta=xml` – naselja i odredišne urede, uključujući `brojPu`, `nazivPu` i `naselje`.

Po želji pokušava preuzeti i dopunski izvor:

- `https://www.posta.hr/postanskiurediRh_rv.aspx?vrsta=xml` – zaseban imenik fizičkih poštanskih ureda.

Ako automatski dohvat primarnog XML-a nije dostupan, preuzmite tu datoteku u direktorij projekta i predajte je skripti:

```bash
curl -fL 'https://www.posta.hr/mjestaRh.aspx?vrsta=xml' -o ./mjestaRh.xml
test -s ./mjestaRh.xml
npm run postal:refresh -- ./mjestaRh.xml
npm run pages:sync
npm run postal:check
npm test
```

Ako imate i lokalnu kopiju dopunskog imenika, možete predati obje datoteke:

```bash
curl -fL 'https://www.posta.hr/postanskiurediRh_rv.aspx?vrsta=xml' -o ./postanskiUredi.xml
npm run postal:refresh -- ./mjestaRh.xml ./postanskiUredi.xml
```

Skripta provjerava najmanje 1000 zapisa naselja, najmanje 500 jedinstvenih poštanskih ureda i kontrolne veze `10000 — Zagreb` te `48306 — Sokolovac`. Postojeće datoteke zamjenjuje tek nakon uspješne provjere primarnog XML-a i stvarnog indeksa. Metapodatci o statusu, datumu uvoza i izvoru pohranjuju se u `src/data/data-meta.json`. Potpuni XML-ovi nisu bili dostupni u okruženju izrade ovog paketa zbog mrežnog ograničenja; zato isporučeni ZIP i dalje sadrži početne, nepotpune skupove. Službeni izvori i poveznice nalaze se u [docs/IZVORI.md](docs/IZVORI.md).

### Banke i VBDI

`src/data/banks.json` sadrži mapiranje hrvatskih vodećih brojeva u banke. VBDI se ne upisuje zasebno – izdvaja se iz IBAN-a. Metapodatci o izvoru i datumu provjere nalaze se u `src/data/data-meta.json`.

### Šifre namjene

`src/data/purpose-codes.js` sadrži lokalni skup četveroslovnih šifri namjene i hrvatske nazive iz HUB-ova objavljenog popisa. Autocomplete prikazuje oznaku i naziv (primjerice `COST — Troškovi`), ali u HUB3A zapis sprema se samo četveroslovna šifra; pretraživanje obuhvaća i oznaku i naziv.

### Valuta

`src/data/currencies.js` sadrži jedinu dopuštenu valutu za ovaj HUB 3A obrazac: `EUR`. Polje je prikazano kao nepromjenjiv tekstualni unos, a ne kao autocomplete.

## Objava na GitHub Pages

### Grane `main` i `gh-pages`

Projekt koristi dvije grane istog Git repozitorija. `main` sadrži React izvorni kod, testove, skripte i dokumentaciju. `gh-pages` sadrži samo statičku aplikaciju iz direktorija `site/`. Ako GitHub prikazuje poruku *Your GitHub Pages site is currently being built from the gh-pages branch*, provjerite da je u **Settings → Pages → Build and deployment** odabrano `gh-pages` i `/(root)`. Nije potrebno spajati `main` u `gh-pages`.

### Jedinstvena instalacijska skripta

Raspakirajte paket izvan postojećeg Git repozitorija. Za raspored direktorija koji koristi ovaj projekt:

```bash
PKG_DIR="$HOME/www/react-sandbox/barcode-generator-hr"
REPO_DIR="$HOME/www/react-sandbox/barcode"
"$PKG_DIR/install.sh" "$REPO_DIR"
```

`install.sh` sada obavlja cijeli postupak izdanja:

1. Provjerava Git radno stablo i udaljene grane, zatim dohvaća `origin` i prelazi na `main`.
2. Uspoređuje oba lokalna poštanska skupa s onima na `main`. Ako `main` sadrži potpuniji ili noviji skup naselja ili ureda, zadržava ga umjesto da ga prepiše početnim podacima iz novog ZIP-a. Broj zapisa nije dovoljan: provjerava stvarni indeks, najmanje 500 ureda te kontrolna mapiranja `10000 — Zagreb` i `48306 — Sokolovac`. Ako su podaci stari ili nemaju `postalOffice`, traži osvježavanje primarnog XML-a.
3. Ako poštanski indeks nije potpun ili mu nedostaje kontrolno mapiranje, objava se prekida prije sinkronizacije grana. Za razvojno testiranje postoji eksplicitna opcija `--allow-incomplete-postal-data`, ali ona nije preporučena za objavu.
4. Sinkronizira statičku verziju naredbom `npm run pages:sync`, pokreće `npm test` i `npm run build`; ako Vite nedostaje, nudi instalaciju razvojnih ovisnosti.
5. Sinkronizira razvojni projekt na `main` te zasebno traži potvrdu za commit i `git push origin main`.
6. Prelazi na `gh-pages`, kopira samo sadržaj `site/` u korijen grane te zasebno traži potvrdu za commit i `git push origin gh-pages`.
7. Nakon uspjeha vraća repozitorij na granu s koje je postupak pokrenut.

Skripta zahtijeva `git`, `rsync`, `node` i `npm`, čisto Git radno stablo te udaljene grane `origin/main` i `origin/gh-pages`. Ne odbacuje nepohranjene promjene, ne koristi `git reset` ni prisilni push. Čuva `.git`, `.github`, `CNAME`, lokalni `node_modules` i `dist` pri sinkronizaciji razvojnog projekta; pri objavi statičke verzije čuva Git metapodatke, `.github`, `CNAME`, `README.md` i `LICENSE`.

Za objavu se preporučuje uobičajeni interaktivni način. Opcija `--yes` automatski potvrđuje sve upite i namijenjena je automatiziranim postupcima. Ako je poštanski šifrarnik nepotpun, skripta prekida objavu prije izmjene grana. Opcija `--allow-incomplete-postal-data` namijenjena je samo svjesnom razvojnom testiranju i ne preporučuje se za javnu stranicu.

### Ručni postupak (ako ne želite koristiti `install.sh`)

U direktoriju paketa pokrenite:

```bash
npm run pages:sync
npm test
npm run build
```

Zatim na `main` kopirajte razvojni projekt iz paketa uz očuvanje `.git`, instaliranih `node_modules` i eventualne `.github` konfiguracije. Na `gh-pages` kopirajte isključivo sadržaj `site/` u korijen grane. Nakon pregleda `git diff --check` i `git status --short` napravite commit i push odgovarajuće grane.

### Provjera potpunosti autocomplete indeksa poštanskih brojeva

Broj zapisa naselja sam po sebi ne jamči da je potpun i popis odredišnih poštanskih ureda. Stariji šifrarnici mogu imati samo `postalCode` i `city`, bez izričitog naziva ureda. Provjerite stvarni indeks naredbom:

```bash
npm run postal:check
```

Za potpunu izgradnju indeksa očekuje se najmanje 500 različitih poštanskih ureda. Dovoljan je primarni XML „Naselje i odredišni poštanski ured”, jer sadrži `brojPu` i `nazivPu`. Zasebni imenik fizičkih poštanskih ureda dodatni je izvor i nije preduvjet:

```bash
npm run postal:refresh
npm run pages:sync
npm test
```

`install.sh` automatski provjerava broj stvarno dostupnih prijedloga i kontrolne urede. Ako indeks nije potpun ili mu nedostaje `48306 — Sokolovac`, nudi osvježavanje primarnog XML-a. Ako provjera nakon osvježavanja i dalje ne prolazi, objava se prekida prije sinkronizacije grana. Time se sprječava tiha objava verzije u kojoj polje mjesta radi, ali polje poštanskog broja prikazuje samo početni skup ureda.

## Lokalni razvoj React inačice

### Preduvjeti

- Node.js `22.12.0` ili noviji.
- npm.

### Pokretanje

Iz korijena projekta:

```bash
npm install
npm run dev
```

Vite će pokrenuti razvojni poslužitelj i ispisati lokalnu adresu aplikacije.

### Provjera i produkcijska izgradnja

```bash
npm test
npm run build
npm run preview
```

Produkcijska izgradnja nalazi se u direktoriju `dist/`.

### Sinkronizacija statičke inačice

Statička inačica u `site/` dijeli validacijsku logiku, modele plaćanja, CSS, šifrarnike i PDF417 biblioteku s React projektom. Nakon promjene zajedničkih datoteka pokrenite:

```bash
npm run pages:sync
```

Skripta sinkronizira zajedničke module i resurse, ali ne pretvara React komponente u statički JavaScript. Promjene sučelja napravljene samo u `src/App.jsx` treba zasebno prenijeti u `site/index.html` i `site/app.js`. Nakon toga pokrenite testove i provjerite objavljivu verziju.

## Struktura projekta

```text
src/
  App.jsx                  React sučelje i logika obrasca
  main.jsx                 React ulazna točka
  styles.css               responzivni stilovi i stilovi ispisa
  data/
    banks.json             lokalno mapiranje VBDI-ja u banke
    postal-places.json     naselja i pripadajući odredišni uredi
    postal-offices.json    dopunski imenik poštanskih ureda
    data-meta.json         izvori, datumi i status lokalnih podataka
    purpose-codes.js       šifrarnik šifri namjene
    currencies.js          dopuštena valuta HUB 3A obrasca
  lib/
    validation.js          validacija podataka i izgradnja HUB3A zapisa
    autocomplete.js         filtriranje lokalnih prijedloga
    payment-models.js      pravila modela poziva na broj

site/
  index.html               statičko HTML sučelje za GitHub Pages
  app.js                   logika statičkog sučelja
  styles.css               stilovi
  data.js                  lokalni podaci i metapodaci
  data/                    dodatni lokalni moduli šifrarnika
  lib/                     zajednički validacijski moduli
  js/                      PDF417 biblioteka i pomoćne biblioteke
  .nojekyll                isključuje Jekyll obradu

public/
  favicon.svg
  js/                      izvorne datoteke PDF417 biblioteke

scripts/
  refresh-postal-data.mjs  uvoz/obnova lokalnog poštanskog šifrarnika
  postal-data-parser.js    normalizacija i izdvajanje parova naselje–poštanski broj
  sync-pages.mjs           sinkronizacija zajedničkih datoteka u site/

test/                      Node.js automatski testovi
docs/
  GITHUB-PAGES.md          dodatne upute za objavu
  IZVORI.md                izvori i datumi provjere
  VALIDACIJA-PLACANJA.md   dodatna pravila modela i poziva na broj
  UX-UI-REVIZIJA.md        bilješke o UX/UI provjeri

install.sh                provjere, sinkronizacija main/gh-pages, interaktivni commit/push
package.json              skripte, ovisnosti i verzije alata
README.md                 ova dokumentacija
LICENSE                   licencija projekta / priložene biblioteke
```

## Testiranje

Automatski testovi pokreću se naredbom:

```bash
npm test
```

Testni paket koristi ugrađeni Node.js test runner (`node:test`) i pokriva:

- provjeru hrvatskog IBAN-a i prepoznavanje VBDI-ja
- parsiranje iznosa i pretvorbu u cente
- pravila modela i kontrolne znamenke poziva na broj
- dopuštenu valutu i šifre namjene
- izgradnju HUB3A zapisa i PDF417 matrice
- relativne putanje i postojanje svih modula statičke Pages inačice
- početnu vidljivost samo prvog koraka obrasca i uvjetno prikazivanje ostalih koraka
- lokalno ponašanje autocomplete izbornika, status prepoznavanja banke i četverostruku izvornu rezoluciju PNG-a
- parsiranje reprezentativne XML strukture za poštanske podatke i ručni unos mjesta izvan početnog šifrarnika
- ponašanje `install.sh` u Git repozitoriju i Git worktreeju

Za objavu statičke inačice nije potrebno instalirati npm ovisnosti. Navedeni automatski testovi i razvojni alati ipak zahtijevaju Node.js; integracijski test instalacijske skripte zahtijeva i Bash, Git te `rsync`.

## Poznate granice i odgovornost za podatke

- Ugrađeni poštanski šifrarnik sadrži početni skup od 60 zapisa, a ne potpunu bazu Hrvatske pošte. Nepoznate kombinacije zato se ne mogu uvijek potvrditi.
- Mapiranje VBDI-ja lokalni je šifrarnik. Prepoznavanje banke ne jamči da je račun aktivan ili da je primatelj točno identificiran.
- Provjera IBAN-a potvrđuje format i kontrolne znamenke, ali ne provjerava postojanje, status ni vlasništvo računa.
- Provjera modela potvrđuje formalnu usklađenost poziva na broj s implementiranim pravilima. Ne potvrđuje da je primatelj upravo taj broj dodijelio platitelju.
- Posebni modeli za pojedine vrste prihoda, institucije ili banke nisu obuhvaćeni kao univerzalne opcije.
- Generiranje barkoda ne izvršava plaćanje, ne šalje nalog banci i ne potvrđuje njegovo prihvaćanje.
- Prije stvarne uporabe usporedite podatke s instrukcijama za plaćanje koje je dostavio primatelj.

## Izvori i specifikacije

Pravila formata i validacije u projektu oslanjaju se na sljedeće izvore. Poveznice i dodatni kontekst nalaze se u [`docs/IZVORI.md`](docs/IZVORI.md) i [`docs/VALIDACIJA-PLACANJA.md`](docs/VALIDACIJA-PLACANJA.md).

- **Hrvatska udruga banaka (HUB)** – [Uputa o upotrebi PDF417 2D barkoda na papirnatim nalozima za plaćanje u domaćem platnom prometu (HUB3A), verzija 6](https://www.hub.hr/sites/default/files/inline-files/2DBK_EUR_Uputa_1.pdf).
- **HUB / FINA** – [Jedinstveni pregled osnovnih modela poziva na broj, primjena od 1. travnja 2022.](https://www.hub.hr/sites/default/files/inline-files/Jedinstveni%20pregled%20osnovnih%20modela%20poziva%20na%20broj%20-%20primjena%20travanj%202022_0.pdf).
- **HUB** – [Šifre namjene](https://www.hub.hr/index.php/hr/sifre-namjene).
- **Hrvatska narodna banka** – [Odluka o transakcijskim računima](https://narodne-novine.nn.hr/clanci/sluzbeni/full/2025_01_13_123.html) i [Popis kreditnih institucija](https://www.hnb.hr/temeljne-funkcije/supervizija/popis-kreditnih-institucija).
- **Hrvatska pošta** – [Preuzimanje podataka o poštanskim uredima](https://www.posta.hr/preuzimanje-podataka-o-postanskim-uredima-6543/6543).
- **Hrvatska poštanska banka** – [Uputa za popunjavanje naloga HUB 3 i HUB 3A u eurima](https://www.hpb.hr/UserDocsImages/poslovni-korisnici/2023/Uputa%20za%20popunjavanje%20naloga%20HUB3_Hub3a_euro.pdf).
- **GitHub Docs** – [Configuring a publishing source for your GitHub Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Tehnologije i licencije

React inačica koristi:

- React `19.3.1`
- React DOM `19.3.1`
- Vite `8.4.1`
- `fast-xml-parser` `5.12.1` za obradu XML-a u skripti za poštanske podatke

Statička Pages inačica koristi standardne pregledničke tehnologije i lokalno priložene JavaScript biblioteke. PDF417 biblioteka nalazi se u `public/js/` i `site/js/`, zajedno s tekstom licence GNU LGPL-3.0. Ostale ovisnosti imaju vlastite licence; pojedinosti su u datotekama licence i izvornoj dokumentaciji paketa.

---

*Dokumentacija odgovara strukturi izdanja 2.4.22. Prije produkcijske uporabe provjerite aktualnost vanjskih specifikacija i osvježite primarni šifrarnik „Naselje i odredišni poštanski ured”. Dopunski imenik fizičkih ureda nije obvezan.*


## Izdanje 2.4.9 – popravci testova instalacije

- Integracijski testovi instalacijske skripte sada uklanjaju ANSI kontrolne sekvence prije tekstualnih usporedbi, pa nisu ovisni o bojama terminala.
- Test migracije starog poštanskog šifrarnika samostalno stvara početne podatke, neovisno o tome sadrži li radni paket već puni šifrarnik nakon `npm run postal:refresh`.
- Puna baza u stvarnom razvojnom projektu ostaje sačuvana; testne početne baze postoje samo u privremenim testnim direktorijima.


## Izdanje 2.4.10 – mobilno zaglavlje koraka i zaobljeni tabovi

- U mobilnom prikazu tekstualni dio `.section-heading` može se suziti bez guranja numeričke oznake koraka. `.section-icon` ima fiksnu fleksibilnu osnovu od 46 px, odnosno 36 px na zaslonima do 390 px, pa zadržava postojeće dimenzije i ne spljošti se kada opis prvog koraka prelama tekst.
- Navigacija koraka vizualno je povezana s karticom obrasca. Aktivni tab koristi istu površinsku boju i rub kao sadržaj ispod njega, a ostali tabovi zadržavaju svoje pozadinske boje i obrube.
- Na preglednicima koji podržavaju CSS `shape()` aktivni tab dobiva zaobljene donje prijelaze pomoću `clip-path`, prema pristupu iz [Modern CSS Round-Out Tabs](https://blog.master.dev/modern-css-round-out-tabs/). Ostali preglednici dobivaju jednostavniji fallback sa zaobljenim gornjim kutovima.
- Dimenzije, raspored stupaca, unutarnji razmaci i tipografija steppera ostaju nepromijenjeni; uklonjen je samo razmak između navigacije i kartice kako bi aktivni tab mogao dijeliti zajednički rub s karticom.
- CSS je sinkroniziran između React/Vite i GitHub Pages inačice.


## Izdanje 2.4.11 – završno spajanje aktivnog taba i mobilni razmaci

- Kada je aktivan prvi korak („Platitelj”), gornji lijevi kut obrasca nema zaobljenje kako bi se spojio s lijevim donjim prijelazom aktivnog taba. Kada je aktivan treći korak („Plaćanje”), na isti se način uklanja samo gornje desno zaobljenje. Drugi korak zadržava oba gornja zaobljena kuta.
- React inačica označava obrazac klasom `form-card--step-N` prema aktivnom koraku; statička inačica tu klasu ažurira pri svakoj navigaciji. Time se ne oslanja na `:has()` selektor za povezivanje taba i obrasca.
- Na mobilnim zaslonima povećan je vodoravni unutarnji razmak stepper tabova na 8 px, odnosno 6 px na zaslonima do 390 px. Brojevi, visina tabova i veličina tipografije nisu mijenjani.
- Izmjene su jednake u React/Vite i GitHub Pages inačici.


## Izdanje 2.4.12 – responzivni mobilni stepper

- Na zaslonima širine do 480 px koraci se prikazuju okomito: broj koraka nalazi se iznad naziva. Time naziv više ne dijeli ograničenu vodoravnu širinu s kružnom oznakom.
- Sva tri taba zadržavaju jednake širine, centriran sadržaj, vidljive bočne obrube i najmanje 64 px visine; na zaslonima do 350 px visina je 60 px.
- Vodoravni raspored ostaje nepromijenjen na širim mobilnim zaslonima, tabletima i stolnim računalima.
- Izmjena je jednaka u React/Vite i GitHub Pages inačici; zaobljeni aktivni tab i njegovo spajanje s karticom ostaju sačuvani.


## Izdanje 2.4.15 – jednak i vodoravan mobilni stepper

- Na zaslonima do 480 px broj koraka i naziv ponovno se prikazuju jedan pokraj drugoga, kao na desktopu.
- Mobilni stepper koristi fleksibilni raspored s tri jednaka stupca (`flex: 1 1 0`), pa širina aktivnog taba više ne ovisi o njegovu sadržaju ili stanju.
- Aktivni tab zadržava CSS `shape()` round-out oblik i spajanje s karticom; za preglednike bez podrške ostaje zaobljeni fallback.
- Na vrlo uskim zaslonima smanjuju se samo unutarnji razmaci i oznaka broja, bez slaganja broja iznad naziva.
- Za mobilne širine tadašnji zajednički `tab-girth` pseudoelemenata aktivnog taba smanjen je s desktopnih 10/9 px na prilagodljivih 3–4/2–3 px.
- Desktop izgled i postojeći raspored ostaju nepromijenjeni; izmjena je jednaka u React/Vite i GitHub Pages inačici.

### Predmemorija preglednika i objava novih verzija

Pri svakom izdanju povećajte `version` u `package.json`, a zatim pokrenite `npm run pages:sync`. Skripta automatski dodaje `?v=<verzija>` CSS-u, JavaScriptu, faviconu i lokalnim ES-module uvozima statičke GitHub Pages verzije. Tako Firefox i drugi mobilni preglednici preuzimaju nove resurse umjesto da ponovno koriste staru predmemoriranu datoteku istog naziva. React/Vite produkcijska izgradnja zasebno koristi hashirane nazive izlaznih resursa.


## Izdanje 2.4.16 – odvojeni gornji i donji lukovi mobilnog taba

- Geometrija `clip-path: shape()` sada koristi zasebne varijable `--tab-top-girth` i `--tab-bottom-girth`.
- Na mobilnim zaslonima smanjuje se samo donji luk koji povezuje aktivni tab s karticom; gornji lijevi i desni kut zadržavaju zaobljenje od 10/9 px kao na desktopu.
- Time se uklanja kvadratičan izgled aktivnog taba na najmanjim zaslonima, bez promjene širine tabova, vodoravnog rasporeda ili desktop dizajna.
- `pages:sync` osvježava verzijske oznake resursa na `?v=2.4.16`.


## Izdanje 2.4.17 – simetrična geometrija aktivnog taba

- Ispravljena je geometrija `clip-path: shape()` aktivnog taba: lijevi i desni donji luk sada koriste isti horizontalni radijus (`--tab-top-girth`), dok `--tab-bottom-girth` određuje samo vertikalnu dubinu spoja s obrascem.
- Time su lijeva i desna strana zrcalno simetrične i na mobilnim zaslonima, gdje se dubina donjeg spoja smanjuje. Gornji lijevi i desni kut ostaju jednaki.
- Nisu mijenjani širina tabova, njihov vodoravni raspored, dimenzije oznaka ni desktop dizajn.
- `pages:sync` postavlja nove cache-busting oznake `?v=2.4.17`.


## Izdanje 2.4.22 – navigacija koracima i dosljedniji tabovi

- Navigacija dopušta izravan klik na treći korak čim su svi prethodni koraci valjani. Nakon povratka s trećeg na drugi korak, tab trećeg koraka ostaje dostupan dok su podaci primatelja valjani; ako nisu, navigacija otvara prvi korak s pogreškom i fokusira nevaljano polje.
- Provjera preduvjeta zajednička je React i statičkoj GitHub Pages inačici. Neobvezna polja platitelja ne blokiraju prijelaz kada su prazna, ali djelomično unesene nevaljane vrijednosti blokiraju ga.
- Sve tri oznake koraka koriste isti oblik i round-out spoj s karticom obrasca. Aktivni, dovršeni, dostupni i nedostupni koraci razlikuju se bojom, a ne osnovnom geometrijom. U fallback prikazu bez podrške za CSS `shape()` svi tabovi zadržavaju jednake zaobljene gornje kutove i ravni donji spoj.
- Status prepoznate banke ostaje u jednom retku uz statusnu točku; dulji tekst prelama se unutar vlastitog bloka, bez prebacivanja ispod točke.
- Prijedlozi šifre namjene prikazuju četveroslovni kod i hrvatski naziv iz HUB-ova objavljenog popisa. Pretraživanje radi po kodu i nazivu, a u HUB3A zapisu ostaje samo kod.
- Dodani su regresijski testovi za navigaciju, pretraživanje/oznake šifri namjene, status banke i zajedničku geometriju tabova. `pages:sync` postavlja nove cache-busting oznake `?v=2.4.22`.


## Izdanje 2.4.21 – poravnanje oznaka koraka i obvezna polja

- Oznake `01`, `02` i `03` poravnate su uz gornji rub zaglavlja, neovisno o visini sadržaja, opisu ili prelamanju naslova.
- Uklonjen je dugi opis neobveznih podataka platitelja. Sva polja bez zvjezdice ostaju neobvezna.
- Obvezna polja dobivaju crvenu zvjezdicu uz naziv, uz kratku legendu „* Obvezno polje”. Izvorni atribut `required` na kontrolama ostaje sačuvan radi validacije i pristupačnosti.
- Isti prikaz primijenjen je u React/Vite aplikaciji i statičkoj GitHub Pages inačici.
- `pages:sync` postavlja nove cache-busting oznake resursa na `?v=2.4.21`.


## Izdanje 2.4.20 – puna širina aktivnog mobilnog taba

- Ispravljena je putanja `clip-path: shape()` aktivnog taba. Lijeva i desna bočna stranica sada ostaju na vanjskim rubovima Flexbox elementa (`x = 0` i `x = 100%`), umjesto da se obje uvlače prema sredini.
- Gornji kutovi zadržavaju zaobljenje, a donji kutovi i dalje imaju round-out spoj s karticom obrasca. Na mobitelu se smanjuje samo vertikalna dubina donjih lukova.
- Sva tri taba zadržavaju jednake Flexbox širine; aktivni tab sada je i vizualno jednake širine te poravnat s obrascem. Nisu mijenjani sadržaj, dimenzije elemenata, razmaci ni ponašanje navigacije.
- Dodan je regresijski test koji provjerava da obje bočne stranice aktivnog oblika dodiruju puni rub elementa.
- `pages:sync` postavlja nove cache-busting oznake resursa na `?v=2.4.20`.


## Izdanje 2.4.19 – nastavak prekinute instalacije

- `install.sh` ostaje jedina ulazna točka za sinkronizaciju razvojnog projekta na `main` i statičke objave na `gh-pages`.
- Ako prethodno pokretanje ostavi nepohranjene promjene (primjerice prekid nakon `rsync` ili `git diff --check`), skripta ih prikazuje i nudi spremanje u sigurnosni stash.
- Stash obuhvaća praćene i nove neversionirane datoteke. Nakon potvrde skripta sama nastavlja testove, Vite izgradnju, commit i interaktivni push obiju grana.
- Prije stashiranja provjerava sadrži li nepohranjeno lokalno `main` stablo valjaniji potpuni poštanski šifrarnik. Ako ga sadrži, čuva ga u direktoriju paketa kako se podaci ne bi izgubili tijekom oporavka.
- Sigurnosni stash ostaje lokalno dostupan naredbom `git stash list`; skripta ga ne briše niti automatski vraća jer može sadržavati djelomičnu staru objavu.
- Neriješeni merge konflikti ili odbijanje stashiranja sigurno zaustavljaju postupak bez prepisivanja promjena.
