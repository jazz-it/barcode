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
3. Uspoređuje lokalni poštanski šifrarnik s onim na `main`. Ako `main` sadrži potpuniji ili noviji skup, kopira ga u paket kako novi ZIP s početnim skupom ne bi prebrisao već uvezenu bazu.
4. Za nepotpun šifrarnik traži dodatnu potvrdu. Pokreće `npm run pages:sync`, `npm test` i `npm run build` u direktoriju paketa. Ako Vite nije instaliran, nudi `npm install --include=dev`.
5. Sinkronizira izvorni projekt na `main` i zasebno traži potvrdu za commit i `git push origin main`.
6. Prelazi na `gh-pages`, radi fast-forward ažuriranje s `origin/gh-pages`, kopira samo `site/` u korijen grane i zasebno traži potvrdu za commit i `git push origin gh-pages`.
7. Nakon uspjeha vraća repozitorij na granu s koje je postupak pokrenut.

Prije pokretanja pohranite ili stashajte sve postojeće promjene u ciljnom repozitoriju. Skripta se namjerno prekida ako pronađe nepohranjene promjene ili ne može napraviti fast-forward. Ne koristi `git reset`, `git clean` ni `git push --force`.

Za automatizaciju postoji `--yes`, a za izričitu objavu nepotpunog šifrarnika `--allow-incomplete-postal-data`. U redovitom radu preporučuje se interaktivni način.

## Osvježavanje poštanskog šifrarnika

Prije objave potpune baze pokrenite iz direktorija paketa:

```bash
npm install --include=dev
npm run postal:refresh
npm run pages:sync
npm test
```

U XML-u Hrvatske pošte `brojPu` označava poštanski broj odredišnog ureda, `nazivPu` naziv ureda, a `naselje` stvarno naselje. Više naselja može biti vezano uz isti ured. Skripta grupira polje poštanskog broja po samom `brojPu` i bira najčešći naziv `nazivPu` u zapisima za taj broj; time se u popisu prikazuje jedan ured po broju, a ne sva njegova naselja. Autocomplete poštanskog broja grupira podatke po samom `brojPu` i prikazuje jedan odredišni ured po broju (npr. `10000 — Zagreb` ili `20207 — Mlini`), bez popisa svih naselja koja taj ured opslužuje. Autocomplete mjesta nudi stvarna naselja (npr. `Mlini — 20207`), a točno podudaranje stavlja ispred djelomičnih rezultata.

## Putanje i resursi

Statička objava koristi relativne putanje (`./styles.css`, `./app.js`, `./js/...`) pa radi na korijenskoj domeni i na projektnoj putanji `https://korisnik.github.io/ime-repozitorija/`. Datoteka `.nojekyll` sprječava Jekyll da preskače direktorije s točkom.
