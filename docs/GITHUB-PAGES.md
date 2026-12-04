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
3. Uspoređuje zasebne skupove naselja i poštanskih ureda s onima na `main`. Ako `main` sadrži potpuniji ili noviji skup, kopira ga u paket. Potpun šifrarnik naselja dovoljan je za izvođenje glavnih odredišnih ureda čak i kada je dopunski imenik ureda početni.
4. Za nepotpun šifrarnik traži dodatnu potvrdu. Pokreće `npm run pages:sync`, `npm test` i `npm run build` u direktoriju paketa. Ako Vite nije instaliran, nudi `npm install --include=dev`.
5. Sinkronizira izvorni projekt na `main` i zasebno traži potvrdu za commit i `git push origin main`.
6. Prelazi na `gh-pages`, radi fast-forward ažuriranje s `origin/gh-pages`, kopira samo `site/` u korijen grane i zasebno traži potvrdu za commit i `git push origin gh-pages`.
7. Nakon uspjeha vraća repozitorij na granu s koje je postupak pokrenut.

Prije pokretanja pohranite ili stashajte sve postojeće promjene u ciljnom repozitoriju. Skripta se namjerno prekida ako pronađe nepohranjene promjene ili ne može napraviti fast-forward. Ne koristi `git reset`, `git clean` ni `git push --force`.

Za automatizaciju postoji `--yes`, a za izričitu objavu nepotpunog šifrarnika `--allow-incomplete-postal-data`. U redovitom radu preporučuje se interaktivni način.

## Osvježavanje poštanskih podataka

Aplikacija koristi dva službena skupa Hrvatske pošte: naselja s odredišnim uredima i zaseban imenik poštanskih ureda. Iz direktorija paketa pokrenite:

```bash
npm install --include=dev
npm run postal:refresh
npm run pages:sync
npm test
```

Ako automatski dohvat nije dostupan, preuzmite oba XML-a i navedite njihove putanje:

```bash
curl -fL 'https://www.posta.hr/mjestaRh.aspx?vrsta=xml' -o ./mjestaRh.xml
curl -fL 'https://www.posta.hr/postanskiurediRh_rv.aspx?vrsta=xml' -o ./postanskiUredi.xml
npm run postal:refresh -- ./mjestaRh.xml ./postanskiUredi.xml
npm run pages:sync
npm test
```

Prvi XML sadržava `brojPu` (broj odredišnog ureda), `nazivPu` (naziv odredišnog ureda) i `naselje` (naselje). Iz svih se naselja izvodi jedan prijedlog po poštanskom broju. Drugi XML dopunjuje imenik ureda i lokacija. Autocomplete poštanskog broja zato ne ovisi o tome je li zasebni imenik ureda potpun: djelomičan imenik ne smije sakriti podatke koji već postoje u potpunom skupu naselja. Primjeri: `10000` → `10000 — Zagreb`, `20207` ili upit `2027` → `20207 — Mlini`. Polje mjesta zasebno vraća naselja, primjerice `Mlini — 20207`.

## Putanje i resursi

Statička objava koristi relativne putanje (`./styles.css`, `./app.js`, `./js/...`) pa radi na korijenskoj domeni i na projektnoj putanji `https://korisnik.github.io/ime-repozitorija/`. Datoteka `.nojekyll` sprječava Jekyll da preskače direktorije s točkom.
