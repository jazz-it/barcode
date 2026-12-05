# Službeni izvori i datumi provjere

Izvori provjereni 4. prosinca 2026. Tehnička pravila aplikacije primarno se oslanjaju na dokumente Hrvatske udruge banaka (HUB), FINA-e, Hrvatske narodne banke (HNB) i Hrvatske pošte.

## HUB3A / PDF417

- **Hrvatska udruga banaka (HUB)**, *Uputa o upotrebi PDF417 2D barkoda na papirnatim nalozima za plaćanje u domaćem platnom prometu (obrazac HUB3A)*, verzija 6, rujan 2022. [PDF – službena specifikacija](https://www.hub.hr/sites/default/files/inline-files/2DBK_EUR_Uputa_1.pdf)
  - Odnosi se isključivo na HUB3A obrazac.
  - Definira 14 redaka zapisa, UTF-8, dopuštene znakove, ograničenja polja, EUR i iznos u centima.
- **HUB**, *Jedinstveni pregled osnovnih modela poziva na broj*, primjena od 1. travnja 2022. [Službena stranica s dokumentima](https://www.hub.hr/hr/poziv-na-broj-jedinstveni-pregled-osnovnih-modela) · [PDF – hrvatska verzija](https://www.hub.hr/sites/default/files/inline-files/Jedinstveni%20pregled%20osnovnih%20modela%20poziva%20na%20broj%20-%20primjena%20travanj%202022_0.pdf)
  - Dokument navodi pravila sastavljanja poziva, maksimalne duljine, posebne modele, kontrolne algoritme i posljedicu neusklađenosti sadržaja s modelom.
- **HUB**, *Šifre namjene*. [Službena stranica](https://www.hub.hr/index.php/hr/sifre-namjene) · [PDF s hrvatskim nazivima šifri](https://www.hub.hr/sites/default/files/inline-files/sifre_namjene_ver_sijecanj_2012_0.pdf) (siječanj 2012.)
  - HUB3A specifikacija opisuje polje šifre namjene kao četveroslovnu oznaku prema ISO 20022. Hrvatski nazivi iz PDF-a služe samo za čitljiviji prikaz u autocompleteu; validacija i HUB3A zapis i dalje koriste četveroslovnu oznaku.

## IBAN i banke

- **Hrvatska narodna banka**, *Odluka o transakcijskim računima*, Narodne novine 2025. [Službeni tekst](https://narodne-novine.nn.hr/clanci/sluzbeni/full/2025_01_13_123.html)
  - Čl. 6. propisuje provjeru strukture i kontrolnih brojeva IBAN-a.
  - Čl. 7.–10. opisuju hrvatski račun: HR, dvije kontrolne znamenke, sedmeroznamenkasti vodeći broj i deset znamenaka računa.
- **HNB**, *Popis kreditnih institucija*. [Službeni popis](https://www.hnb.hr/temeljne-funkcije/supervizija/popis-kreditnih-institucija)
  - Stranica je pri provjeri bila ažurirana 17. studenoga 2026.; navodi banke koje imaju odobrenje za rad i podružnicu BKS Bank AG.
- **Vodeći brojevi banaka (VBDI)**. [Pregled s poveznicama na institucije](https://racunovodstvo.hr/korisne-informacije/sifrarnici/vodeci-brojevi-banaka/)
  - Mapiranje kodova u `src/data/banks.json` provjereno je 11. listopada 2026. u odnosu na ovaj pregled i nazive institucija na HNB-ovu popisu. HNB-ov popis institucija ne objavljuje sam VBDI kao zasebnu tablicu.

## Poštanski brojevi i naselja

- **Hrvatska pošta**, *Preuzimanje podataka o poštanskim uredima*. [Službena stranica i poveznice na Excel/XML](https://www.posta.hr/preuzimanje-podataka-o-postanskim-uredima-6543/6543). Stranica objavljuje odvojene skupove „Naselje i odredišni poštanski ured” te „Poštanski ured”.
- **data.gov.hr**, skup podataka *Naselje i odredišni poštanski ured*, izdavač Hrvatska pošta. [Skup podataka](https://data.gov.hr/ckan/hr/dataset/naselje-i-odredisni-postanski-ured)
  - Registar je pri provjeri navodio da je skup zadnji put izmijenjen 20. srpnja 2026.; licencija i učestalost osvježavanja nisu navedene.
- **Hrvatska pošta**, samostalni XML imenik „Poštanski ured”: `https://www.posta.hr/postanskiurediRh_rv.aspx?vrsta=xml`.
- **Hrvatska pošta**, javna tražilica mjesta s pripadajućim poštanskim brojem. [Tražilica](https://www.posta.hr/pretrazivanje-mjesta-s-pripadajucim-postanskim-brojem)
  - Pri ranijoj provjeri prikazivala je 6.787 rezultata. To je referentni opseg tražilice, ne broj zapisa u ZIP-u.

**Format uvoza:** prvi XML sadrži `brojPu` (poštanski broj odredišnog ureda), `nazivPu` (naziv odredišnog ureda) i `naselje` (naziv stvarnog naselja). Parser ih čuva kao `postalCode`, `postalOffice` i `city`. Drugi XML sadrži samostalni imenik poštanskih ureda. Autocomplete poštanskog broja koristi zasebni imenik poštanskih ureda kao primarni izvor, a zapise naselja s izričitim `nazivPu` koristi za dopunu nedostajućih brojeva. Stariji zapisi koji sadrže samo `postalCode` i `city` ne mogu pouzdano odrediti naziv ureda. Kontrola objave zato zahtijeva najmanje 500 ureda te provjerava `10000 — Zagreb` i `48306 — Sokolovac`. Polje mjesta zasebno pretražuje naselja i može ponuditi sjedište ureda ako je objavljeno u zasebnom imeniku.

**Status lokalnih podataka u isporučenom paketu:** `src/data/postal-places.json` i `src/data/postal-offices.json` sadrže početne skupove od 60 zapisa; nisu potpuna baza Hrvatske pošte. Aktualne XML datoteke nije bilo moguće dohvatiti iz okruženja izrade zbog DNS/mrežnog ograničenja. Parserovi testovi uključuju poznatu strukturu XML-a naselja (`brojPu`, `nazivPu`, `naselje`) i reprezentativnu strukturu zasebnog imenika ureda, ali taj drugi XML nije bio dostupan za izravnu end-to-end provjeru. `npm run postal:refresh` obvezno preuzima prvi XML (ili prihvaća njegovu lokalnu kopiju); drugi XML je dopunski i nije preduvjet uspješnog uvoza. Aplikacija i dalje dopušta ručni unos mjesta izvan lokalnog skupa.

## Verzije korištenih alata

- React 19.3.1
- Vite 8.4.1
- fast-xml-parser 5.12.1 (samo za skriptu uvoza poštanskog XML-a)

Verzije paketa fiksirane su u `package.json`. Zbog mrežnog ograničenja u okruženju izrade nije bilo moguće obaviti `npm install` ni Vite produkcijsku izgradnju; vidi odjeljak o provjerama u glavnom `README.md` i završni izvještaj isporuke.

## HUB 3A – dopuštena valuta

Uputa Hrvatske poštanske banke za popunjavanje naloga HUB 3/HUB 3A u eurima navodi da se u polju valute plaćanja na HUB 3A može koristiti samo oznaka nacionalne valute EUR. Aplikacija zato koristi lokalni popis s jednom vrijednošću i blokira generiranje za sve druge oznake.

- Hrvatska poštanska banka, *Uputa za popunjavanje naloga HUB 3 i HUB 3A u eurima*, odjeljak „Valuta plaćanja i iznos”: https://www.hpb.hr/UserDocsImages/poslovni-korisnici/2023/Uputa%20za%20popunjavanje%20naloga%20HUB3_Hub3a_euro.pdf
- SIX, službena ISO 4217 Maintenance Agency: https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html

Popis ISO 4217 koji održava SIX obuhvaća i fondovske i posebne kodove; taj opći popis nije isto što i skup vrijednosti dopuštenih na HUB 3A obrascu.

## GitHub Pages – statička objava

U ZIP-u je unaprijed pripremljen sadržaj `site/` za objavu bez npm izgradnje. `install.sh` kopira ga u mapu koju već koristi GitHub Pages te štiti `.git/`, `.github/`, `CNAME` i `README.md`. Objavljivanje i odabir grane/mape i dalje se određuju postavkama repozitorija na GitHubu.

Za potvrdu razlike između odredišnog ureda i naselja korištena je službena tražilica Hrvatske pošte: poštanski ured 48306 prikazan je kao SOKOLOVAC, dok je Grdak naveden kao naselje povezano s uredom 48306 Sokolovac. Službeni skupovi „Naselje i odredišni poštanski ured” i „Poštanski ured” dostupni su zasebno na stranici za preuzimanje podataka Hrvatske pošte.
