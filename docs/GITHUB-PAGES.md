# Objavljivanje na GitHub Pages

ZIP uključuje gotovu statičku objavu u `site/`, pa za uobičajenu objavu iz grane GitHub Pages nije potrebno pokretati Node.js ili graditi React projekt na računalu.

## Postupak

Raspakirajte paket izvan lokalnog Pages repozitorija, a zatim pokrenite:

```bash
./install.sh /putanja/do/pages-repozitorija
```

Ili za repozitorij koji je konfiguriran da objavljuje mapu `docs/`:

```bash
./install.sh /putanja/do/pages-repozitorija/docs
```

Skripta traži `rsync`, `git` i potvrdu. Za preskakanje potvrde koristite `--yes`. Prije kopiranja provjerava da je cilj unutar Git repozitorija. Zamjenjuje sadržaj objave, uklanja zastarjele datoteke, a čuva `.git/`, `.github/`, `.gitignore`, `.gitattributes`, `.gitmodules`, `CNAME`, `README.md` i `LICENSE` ciljne mape.

Zatim pošaljite izmjene:

```bash
cd /putanja/do/pages-repozitorija
git status --short
git add -A
git commit -m "Ažuriranje HUB3A generatora"
git push
```

U postavkama repozitorija (`Settings → Pages → Build and deployment`) ciljna mapa koju ste predali skripti mora odgovarati odabranoj grani i mapi objave. Skripta ne mijenja GitHub postavke, ne mijenja granu i ne radi `git push` automatski.

## Putanje i resursi

Statička objava koristi samo relativne putanje (`./styles.css`, `./app.js`, `./js/...`) pa radi na korijenskoj domeni i na projektnoj putanji `https://korisnik.github.io/ime-repozitorija/`. Datoteka `.nojekyll` sprječava Jekyll da preskače direktorije s točkom.

## Sinkronizacija zajedničke logike

`site/lib/validation.js` i `site/lib/payment-models.js` kopije su modula iz `src/lib/`. Nakon izmjene validacije, modela, šifrarnika, PDF417 datoteka ili CSS-a pokrenite iz korijena projekta:

```bash
npm run pages:sync
```

`site/app.js` je preglednički ulaz statičkog Pages izdanja. Promjene sučelja napravljene samo u React komponenti `src/App.jsx` potrebno je prenijeti i u statički ulaz prije objave.
