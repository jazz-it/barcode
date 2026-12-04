# HUB3A – PDF417 generator

Web-aplikacija za unos podataka platitelja, primatelja i plaćanja te generiranje PDF417 barkoda za hrvatski nalog za plaćanje HUB 3A.

**Trenutačna verzija: 2.3.1.** U ovoj je verziji ispravljen uvoz službenog XML-a Hrvatske pošte: parser prepoznaje polja `brojPu` (poštanski broj) i `naselje` (naziv naselja).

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

- Trokoračni obrazac za unos podataka platitelja, primatelja i plaćanja.
- Responzivno sučelje za mobilne uređaje, tablete i stolna računala.
- Lokalni prijedlozi za poštanske brojeve, mjesta, šifre namjene i modele poziva na broj.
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

1. **Platitelj** – ime i prezime ili naziv, adresa, poštanski broj i mjesto.
2. **Primatelj** – ime i prezime ili naziv, adresa, poštanski broj i mjesto te IBAN primatelja.
3. **Plaćanje** – iznos, valuta, šifra namjene, model i poziv na broj te opis plaćanja.

Polja poštanskog broja i mjesta nude lokalne prijedloge. Odabirom jednoznačnog poznatog poštanskog broja automatski se popunjava pripadajuće mjesto. Ako mjesto ima više evidentiranih poštanskih brojeva, aplikacija ne odabire proizvoljno jedan, nego traži da korisnik odabere odgovarajući broj.

Nakon unosa IBAN-a aplikacija provjerava njegovu strukturu i kontrolne znamenke. Kada je IBAN valjan i vodeći broj postoji u lokalnom šifrarniku, prikazuje prepoznatu banku i njezin VBDI.

U posljednjem koraku korisnik unosi podatke o plaćanju. Polje valute prikazuje fiksnu vrijednost `EUR`. Gumb za generiranje prikazan je u trećem koraku; generiranje se izvršava tek kada svi obvezni podaci i sva pravila validacije prođu provjeru.

Nakon generiranja prikazuje se PDF417 barkod. Dostupne su akcije **Preuzmi PNG**, **Kopiraj HUB3A zapis** i **Ispis**. Moguće je prikazati i sirovi tekstualni zapis radi kontrole ili daljnje obrade.

## Validacija i pravila HUB 3A

Validacija se provodi u pregledniku prije generiranja zapisa. Osnovna logika nalazi se u `src/lib/validation.js` i `src/lib/payment-models.js`; statička inačica koristi njihove kopije u `site/lib/`.

### Platitelj i primatelj

Tekstualna polja provjeravaju se prema ograničenjima HUB3A formata, dopuštenim znakovima i duljinama. U aplikaciji su definirana sljedeća ograničenja:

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

U isporučenom paketu `src/data/postal-places.json` sadrži početni skup od **60 parova poštanski broj–mjesto**. To nije potpuna baza svih hrvatskih naselja ni svih odredišnih poštanskih ureda. Aplikacija zato omogućuje i ručni unos petoznamenkastog poštanskog broja i mjesta koje trenutačno nije u lokalnom skupu. Poznata kombinacija koja se ne podudara sa šifrarnikom odbija se kada su oba podatka prepoznata; nepoznata kombinacija ne blokira unos jer baza nije potpuna.

Hrvatska pošta objavljuje podatke o naseljima i odredišnim poštanskim uredima u XML/XLSX obliku. Za osvježavanje lokalne baze najprije instalirajte razvojne ovisnosti, a zatim pokrenite skriptu:

```bash
npm install
npm run postal:refresh
npm run pages:sync
```

Skripta preuzima službeni XML iz Hrvatske pošte. U XML-u se poštanski broj nalazi u elementu `brojPu`, a naziv naselja u elementu `naselje`; parser iz svakog zapisa izrađuje par `postalCode`–`city`. Ako automatski dohvat nije dostupan, najprije preuzmite XML u direktorij projekta, a zatim ga predajte skripti:

```bash
curl -fL 'https://www.posta.hr/mjestaRh.aspx?vrsta=xml' -o ./mjestaRh.xml
test -s ./mjestaRh.xml
npm run postal:refresh -- ./mjestaRh.xml
npm run pages:sync
```

Ako ste datoteku spremili drugdje, navedite njezinu stvarnu putanju, primjerice:

```bash
npm run postal:refresh -- "$HOME/Downloads/mjestaRh.xml"
```

Skripta provjerava minimalan očekivani broj zapisa i različitih poštanskih brojeva te neće zamijeniti postojeću bazu ako je rezultat očito nepotpun. Ako navedena lokalna datoteka ne postoji, ispisuje njezinu razriješenu putanju i naredbu za preuzimanje. Nakon uvoza pregledajte broj zapisa i reprezentativne kombinacije manjih naselja prije objave. **U okruženju izrade ovog paketa nije bilo moguće dohvatiti cijeli XML zbog DNS ograničenja**, pa ugrađenih 60 zapisa i dalje nije potpuna baza. Parserovi testovi sada uključuju stvarne nazive polja `brojPu` i `naselje` koje koristi službeni XML. Potpuni izvorni XML nije bio dostupan za izravnu end-to-end provjeru u ovom okruženju.

Izvor: [Hrvatska pošta – preuzimanje podataka o poštanskim uredima](https://www.posta.hr/preuzimanje-podataka-o-postanskim-uredima-6543/6543).

### Banke i VBDI

`src/data/banks.json` sadrži mapiranje hrvatskih vodećih brojeva u banke. VBDI se ne upisuje zasebno – izdvaja se iz IBAN-a. Metapodatci o izvoru i datumu provjere nalaze se u `src/data/data-meta.json`.

### Šifre namjene

`src/data/purpose-codes.js` sadrži lokalni skup četveroslovnih šifri namjene. Aplikacija omogućuje prijedloge i provjerava da unesena vrijednost postoji u tom skupu.

### Valuta

`src/data/currencies.js` sadrži jedinu dopuštenu valutu za ovaj HUB 3A obrazac: `EUR`.

## Objava na GitHub Pages

### Kako je projekt organiziran za objavu

U ovom projektu treba razlikovati **izvornu granu projekta** (uobičajeno `main`) i **granu za objavu** (`gh-pages`). Ako GitHub u postavkama prikazuje poruku:

> Your GitHub Pages site is currently being built from the gh-pages branch.

to znači da GitHub Pages objavljuje sadržaj odabrane mape grane `gh-pages`, a ne sadržaj grane `main`. Nije potrebno spajati cijelu granu `main` u `gh-pages`. Na `gh-pages` treba kopirati samo gotovu statičku aplikaciju iz direktorija `site/`.

Ako je u **Settings → Pages → Build and deployment** odabrano `gh-pages` i `/(root)`, na vrhu te grane moraju se nalaziti `index.html`, `app.js`, `styles.css` i ostali resursi statičke aplikacije. Skripta `install.sh` upravo to radi: sadržaj `site/` kopira u korijen ciljnog repozitorija/grane.

Ako je u postavkama umjesto `/(root)` odabrana mapa `/docs`, cilj instalacije treba biti direktorij `docs/` u radnom stablu grane `gh-pages`.

### Preduvjeti

- Lokalni Git repozitorij povezan s odgovarajućim GitHub repozitorijem.
- Dostupna udaljena grana `origin/gh-pages`.
- `bash`, `git` i `rsync`.
- ZIP paketa raspakiran **izvan** ciljnog Git repozitorija.
- Radno stablo bez nepohranjenih promjena prije promjene grane.

### Postupak za `gh-pages` i `/(root)`

U primjeru se pretpostavlja da je postojeći Git repozitorij u `~/projekti/barcode`, a ZIP je raspakiran u `~/Downloads/barcode-generator-hr`. Prilagodite putanje svojem računalu.

1. Provjerite trenutno stanje repozitorija i pohranite eventualne promjene na `main` prije promjene grane:

   ```bash
   cd ~/projekti/barcode
   git status --short
   ```

   Ako imate promjene koje želite zadržati na `main`, commitajte ih ili ih privremeno spremite pomoću `git stash`.

2. Dohvatite udaljene grane i prijeđite na `gh-pages`:

   ```bash
   git fetch origin

   if git show-ref --verify --quiet refs/heads/gh-pages; then
     git switch gh-pages
   else
     git switch --track -c gh-pages origin/gh-pages
   fi

   git pull --ff-only origin gh-pages
   ```

   Ako `origin/gh-pages` ne postoji, zaustavite se i provjerite postavke GitHub Pagesa te popis udaljenih grana:

   ```bash
   git ls-remote --heads origin
   ```

3. Pokrenite instalacijsku skriptu iz direktorija u koji ste raspakirali ZIP:

   ```bash
   ~/Downloads/barcode-generator-hr/install.sh "$PWD"
   ```

   Skripta će prikazati ciljni direktorij i zatražiti potvrdu. Za preskakanje potvrde dodajte opciju `--yes`:

   ```bash
   ~/Downloads/barcode-generator-hr/install.sh --yes "$PWD"
   ```

4. Pregledajte promjene, provjerite da je `index.html` u korijenu grane te pošaljite objavu:

   ```bash
   git status --short
   git diff --stat
   git diff --check
   test -f index.html && echo "index.html je u korijenu grane gh-pages"

   git add -A
   git commit -m "Objava HUB3A PDF417 generatora"
   git push -u origin gh-pages
   ```

5. Na GitHubu otvorite **Settings → Pages** i provjerite da je izvor objave `Deploy from a branch`, grana `gh-pages`, mapa `/(root)`. Nakon uspješnog objavljivanja, GitHub Pages prikazuje adresu stranice u istom odjeljku.

### Što radi `install.sh`

Skripta kopira sadržaj `site/` u odabranu ciljnu mapu pomoću `rsync --delete`. Time zamjenjuje staru statičku objavu i uklanja njezine zastarjele datoteke. Čuva sljedeće stavke ciljnog direktorija:

- `.git/` ili `.git` datoteku (uključujući Git worktree)
- `.github/`
- `.gitignore`, `.gitattributes` i `.gitmodules`
- `CNAME`, `README.md` i `LICENSE`

**Važno:** druge prilagođene datoteke u ciljnoj mapi mogu biti uklonjene zbog opcije `--delete`. Prije instalacije provjerite stanje repozitorija i pohranite sve što želite sačuvati. Paket mora biti raspakiran izvan ciljnog repozitorija. Skripta ne mijenja GitHub postavke, ne prebacuje granu, ne radi commit i ne izvršava `git push`.

### Zašto se na `gh-pages` ne kopira cijeli `main`

Grana `main` sadrži izvorni React projekt, testove, skripte i dokumentaciju. GitHub Pages u ovoj konfiguraciji treba samo datoteke koje preglednik mora učitati. Zato se na `gh-pages` postavlja sadržaj `site/`, a izvorni projekt ostaje na `main`.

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
    postal-places.json     početni skup poštanskih brojeva i mjesta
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

install.sh                instalacija statičke objave u postojeći Git repozitorij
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

*Dokumentacija odgovara strukturi paketa `barcode-generator-hr-pages-postal-parser-fix.zip` (verzija 2.3.1). Prije produkcijske uporabe provjerite aktualnost vanjskih specifikacija i osvježite lokalne šifrarnike prema službenim izvorima.*
