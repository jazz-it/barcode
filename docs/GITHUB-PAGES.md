# Objavljivanje na GitHub Pages

Projekt koristi dvije grane istog Git repozitorija:

- `main` – React izvorni kod, testovi, dokumentacija i razvojne skripte
- `gh-pages` – statička aplikacija iz direktorija `site/`, objavljena u korijenu grane

U GitHubu, pod **Settings → Pages → Build and deployment**, izvor treba biti `Deploy from a branch`, grana `gh-pages` i mapa `/(root)`. Nije potrebno spajati `main` u `gh-pages`.

## Potpuni postupak izdanja

Raspakirajte paket izvan postojećeg Git repozitorija. Za uobičajeni raspored direktorija pokrenite:

```bash
PKG_DIR="$HOME/www/react-sandbox/barcode-generator-hr"
REPO_DIR="$HOME/www/react-sandbox/barcode"
"$PKG_DIR/install.sh" "$REPO_DIR"
```

Skripta provodi sljedeće korake:

1. Provjerava da je ciljni direktorij korijen Git repozitorija s udaljenim `origin` i čistim radnim stablom.
2. Prelazi na `main` i radi fast-forward ažuriranje s `origin/main`.
3. Uspoređuje zasebne skupove naselja i poštanskih ureda s onima na `main`. Ako `main` sadrži potpuniji ili noviji skup, kopira ga u paket.
4. Provjerava stvarni indeks poštanskih ureda: najmanje 500 ureda te kontrolna mapiranja `10000 — Zagreb` i `48306 — Sokolovac`. Ako provjera ne prolazi, nudi osvježavanje primarnog XML-a `Naselje i odredišni poštanski ured`. Ako ni nakon osvježavanja provjera ne prolazi, objava se prekida prije sinkronizacije grana. Pokreće `npm run pages:sync`, `npm test` i `npm run build`; ako Vite nije instaliran, nudi `npm install --include=dev`.
5. Sinkronizira izvorni projekt na `main` i zasebno traži potvrdu za commit i `git push origin main`.
6. Prelazi na `gh-pages`, radi fast-forward ažuriranje s `origin/gh-pages`, kopira samo `site/` u korijen grane i zasebno traži potvrdu za commit i `git push origin gh-pages`.
7. Nakon uspjeha vraća repozitorij na granu s koje je postupak pokrenut.

Prije pokretanja pohranite ili stashajte sve postojeće promjene u ciljnom repozitoriju. Skripta se namjerno prekida ako pronađe nepohranjene promjene ili ne može napraviti fast-forward. Ne koristi `git reset`, `git clean` ni `git push --force`.

Za automatizaciju postoji `--yes`. Opcija `--allow-incomplete-postal-data` izričito zaobilazi provjeru potpunog indeksa i namijenjena je samo razvojnom testiranju; ne preporučuje se za javnu objavu.

## Osvježavanje poštanskih podataka

Aplikacija koristi primarni službeni skup Hrvatske pošte „Naselje i odredišni poštanski ured”, koji povezuje svako naselje s brojem i nazivom odredišnog ureda. Zaseban imenik fizičkih poštanskih ureda dopunski je izvor i nije preduvjet. Iz direktorija paketa pokrenite:

```bash
npm install --include=dev
npm run postal:refresh
npm run pages:sync
npm test
```

Ako automatski dohvat primarnog XML-a nije dostupan, preuzmite ga i navedite njegovu putanju:

```bash
curl -fL 'https://www.posta.hr/mjestaRh.aspx?vrsta=xml' -o ./mjestaRh.xml
npm run postal:refresh -- ./mjestaRh.xml
npm run pages:sync
npm run postal:check
npm test
```

Prvi XML sadržava `brojPu` (broj odredišnog ureda), `nazivPu` (naziv odredišnog ureda) i `naselje` (naselje). Drugi XML, `postanskiurediRh_rv.aspx?vrsta=xml`, dopunski je imenik fizičkih ureda i nije preduvjet uvoza. Popis ureda koristi službeni naziv iz zasebnog imenika kada je dostupan; primarni XML dopunjava nedostajuće brojeve samo kada izričito sadrži `nazivPu`. Stari zapis `postalCode` + `city` nije dovoljan za pouzdan naziv ureda. Za upit `48` aplikacija prikazuje do 50 rezultata kako se ured `48306 — Sokolovac` ne bi odrezao ograničenjem od 12 prijedloga. Primjeri: `10000` → `10000 — Zagreb`, `20207` ili upit `2027` → `20207 — Mlini`. Polje mjesta zasebno vraća naselja, primjerice `Mlini — 20207`.

## Putanje i resursi

Statička objava koristi relativne putanje (`./styles.css`, `./app.js`, `./js/...`) pa radi na korijenskoj domeni i na projektnoj putanji `https://korisnik.github.io/ime-repozitorija/`. Datoteka `.nojekyll` sprječava Jekyll da preskače direktorije s točkom.

## Verzijsko osvježavanje predmemorije preglednika

Skripta `npm run pages:sync` automatski dodaje `?v=<verzija-paketa>` svim lokalnim CSS, JavaScript i SVG resursima u ulaznim HTML datotekama te svim lokalnim ES-module uvozima statičke inačice. Vrijednost se čita iz `version` polja u `package.json`. Zato svako novo izdanje mora povećati verziju paketa (npr. `2.4.15` → `2.4.16`); nakon `pages:sync` preglednik dobiva nove URL-ove i ne koristi starije predmemorirane datoteke istih naziva.

React/Vite produkcijska izgradnja dodatno koristi Viteove hashirane nazive izlaznih CSS i JavaScript datoteka. Klasične lokalne biblioteke iz `public/js/` i favicon u korijenskom HTML-u također dobivaju verzijski upitni parametar.
