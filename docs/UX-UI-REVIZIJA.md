# UX/UI revizija i korekcije

## Odluke u obrascu

- **Valuta:** HUB 3A koristi EUR. Valuta je prikazana kao nepromjenjivo polje (`readonly`) iste širine, visine, tipografije i poravnanja kao ostala polja. Nema autocompletea jer nema izbora.
- **Model i poziv na broj:** model je odvojeno validiran i pogreška se prikazuje uz model. Promjena modela uklanja zastarjelu pogrešku poziva na broj. HR99 automatski prazni i onemogućuje poziv na broj.
- **Šifra namjene:** prijedlozi prikazuju četveroslovnu oznaku i hrvatski naziv iz HUB-ova objavljenog popisa. Pretraživanje obuhvaća oboje, ali odabirom se pohranjuje samo kod. Prazno polje koristi COST kao zadanu vrijednost.
- **Poštanski broj i mjesto:** povezani su, ali se ne pogađa poštanski broj kada mjesto odgovara više zapisa. Brisanje jednog polja uklanja zastarjelu vrijednost drugoga. Poznati parovi međusobno se provjeravaju.
- **IBAN i banka:** banka se prepoznaje iz VBDI-ja u hrvatskom IBAN-u. Narančasta točka označava da još nema 11 znakova potrebnih za izdvajanje VBDI-ja, zelena označava prepoznat VBDI, a crvena neprepoznat VBDI. Povratna informacija objavljuje se pristupačnim statusnim elementom; točka ostaje uz tekst, koji se prelama unutar svojeg bloka.
- **Navigacija koracima:** sva tri taba imaju isti oblik i round-out spoj s karticom; aktivni, dovršeni, dostupni i nedostupni koraci razlikuju se bojom. Prikazuje se samo sadržaj aktivnog koraka. Iz navigacije je dopušten izravan pristup svakom sljedećem koraku kada su svi prethodni koraci valjani; pokušaj preskakanja nevaljanog koraka otvara prvi korak s pogreškom. Prazna polja platitelja ne blokiraju prijelaz, ali djelomično unesene nevaljane vrijednosti se provjeravaju. Statička inačica koristi istu validacijsku funkciju kao React.
- **Prazni elementi:** prazne globalne poruke, poruke pogreške i sirovi zapis ne zauzimaju prostor niti prikazuju okvir.
- **Poštanski unos:** autocomplete predlaže lokalne zapise, ali ručni unos ostaje dopušten za naselja koja nisu u trenutačnom šifrarniku.

## Responzivnost

- Prijelom na jedan stupac aktivira se ispod 700 px.
- Na zaslonima do 390 px smanjuju se rubni razmaci i sažima indikator koraka.
- Polja imaju najmanje 49 px visine; glavne tipke 46–48 px, a akcije rezultata 46 px.
- Barkod se generira u četverostrukoj izvornoj rezoluciji (4× osnovne dimenzije PDF417 matrice); pregled se skalira prema širini zaslona do najviše 900 px.
- Smanjeno kretanje poštuje `prefers-reduced-motion`.

## Pristupačnost i povratne informacije

- Svako polje ima vidljivu oznaku; poruke pogreške povezuju se preko `aria-describedby` i `aria-invalid`.
- Upute za par poštanskog broja i mjesta povezane su s oba polja.
- Aktivni korak označen je s `aria-current="step"`; promjena koraka premješta fokus na naslov.
- Rezultat generiranja prima fokus, a prepoznavanje banke koristi `role="status"` i `aria-live="polite"`.
- Tipke imaju vidljiv fokus tipkovnice i dovoljno velike dodirne površine.

## Uzrok ranijeg problema s prikazom

Ranija Pages inačica imala je dva neovisna problema: stil `.is-hidden` nije bio definiran, a statička sinkronizacija nije kopirala lokalni modul `site/lib/autocomplete.js` koji je uvozio autocomplete. Prvi problem uzrokovao je prikaz praznih i neaktivnih elemenata, a drugi je sprječavao izvršavanje ulaznog JavaScripta. Oba su ispravljena; testovi provjeravaju CSS pravilo, početno stanje koraka i postojanje svih relativnih ES module putanja.

## Provjere

Automatski testovi pokrivaju validaciju, zapis HUB3A, PDF417 kodiranje i 4× rezoluciju, parsiranje reprezentativne XML strukture, relativne putanje, uvjetnu vidljivost elemenata, pristupačne reference i zamjenu postojeće GitHub Pages objave uz očuvanje `.git`, `.github` i konfiguracijskih datoteka.

Vizualna provjera Chromiumom nije mogla biti provedena jer je preglednik u ovom okruženju blokiran pravilima izvršnog okruženja. Struktura HTML-a, CSS-a i programska logika provjerene su automatiziranim testovima i statičkom analizom; stvarnu provjeru na Pixelu 8 ili emulaciji širine 412 px i desktopu treba obaviti u uobičajenom pregledniku.


## Dodatna mobilna revizija – izdanje 2.4.3

Na temelju snimke zaslona s mobilnog uređaja provedene su sljedeće dorade:

- Pozadinska boja postavljena je i na korijenski element `html` i na `body`. Time se izbjegava prikaz zadane bijele pozadine dokumenta kada mobilni preglednik promijeni vidljivo područje zbog otvaranja tipkovnice.
- U mobilnom prikazu širina tijela, glavnog spremnika i kartica ograničena je na širinu viewporta; horizontalno prelijevanje dokumenta spriječeno je pravilom `overflow-x: clip`.
- Zaglavlje je na uskim zaslonima sažeto: dekorativni znak se skriva, kontrola teme ostaje u desnom stupcu, naslov je manji, a opis zauzima najviše jedan redak.
- Gornji i unutarnji razmaci obrasca smanjeni su kako bi se aktivni korak prikazao ranije, uz zadržavanje čitljivosti i dodirnih površina.
- Font polja za unos eksplicitno je 16 px na mobitelu. To izbjegava automatsko povećavanje fokusa u preglednicima koji povećavaju polja s manjim fontom.
- Dodan je `interactive-widget=resizes-content` u viewport metapodatak za preglednike koji podržavaju prilagodbu layout viewporta mobilnoj tipkovnici.
- Nije postavljen `maximum-scale=1` ni `user-scalable=no`; korisniku ostaje dostupno ručno povećavanje sadržaja.

Automatski testovi provjeravaju podudarnost React i statičkog CSS-a, boju pozadine u obje teme, ograničenja širine, skraćeno zaglavlje i minimalnu veličinu fonta polja. Testovi ne zamjenjuju vizualnu provjeru na fizičkom uređaju.


## Dorada poštanskog autocompletea i neobveznog platitelja – izdanje 2.4.4

- Sva polja prvog koraka (platitelj) neobvezna su. Ako korisnik ne unese ništa, može prijeći na korak primatelja. Unesene vrijednosti i dalje se provjeravaju; drugi i treći korak ostaju obvezni.
- Poštanski autocomplete više ne bira samo neprazan zasebni imenik ureda. Najprije grupira sve zapise naselja prema `brojPu` i `nazivPu`, a zatim ih dopunjuje službenim imenikom ureda. Djelomični popis ureda zato ne skriva brojeve koji postoje u potpunom popisu naselja.
- Brojčani upit `2027` može pronaći `20207` ako je izostavljena jedna nula; točno i početno podudaranje i dalje imaju viši prioritet od općeg djelomičnog podudaranja.
- `install.sh` zahtijeva oba JSON šifrarnika, čuva potpuniji skup s `main` te ne blokira objavu samo zato što je zasebni imenik ureda nepotpun ako je šifrarnik naselja potvrđeno potpun.
- Integracijski test instalacijske skripte sada uvijek stvara deterministički početni paket s jednim zapisom, neovisno o punini podataka u stvarnom radnom projektu.


## Dorada neobveznog platitelja i poštanskog autocompletea – izdanje 2.4.5

- Prvi korak eksplicitno je neobvezan: sva četiri polja platitelja mogu ostati prazna; unesene vrijednosti i dalje se provjeravaju. Obvezna polja primatelja i plaćanja ostaju nepromijenjena. Test pokriva i HTML/React oznake obveznosti i validacijsku funkciju.
- Autocomplete poštanskog broja izvodi jedan prijedlog po odredišnom uredu iz svih zapisa šifrarnika naselja (`brojPu` + `nazivPu`). Zasebni imenik ureda je dopunski izvor; ako sadrži samo početni skup, ne smije sakriti ostale urede iz potpunog šifrarnika naselja.
- Brojčani upit s jednom izostavljenom nulom, primjerice `2027`, rangira `20207 — Mlini` ispred običnih prefiksnih rezultata, a točno podudaranje `10000` prikazuje `10000 — Zagreb`.
- `install.sh` čuva potpuniji šifrarnik naselja koji već postoji na `main`. Nepotpun dopunski imenik poštanskih ureda sam za sebe ne blokira objavu kada potpuni šifrarnik naselja sadrži podatke `brojPu` i `nazivPu`.
- Integracijski testovi pokrivaju prijenos baze s `main`, djelomičan imenik ureda, sinkronizaciju `site/` i objavu na `gh-pages`.


## Izravna navigacija na korak „Primatelj” – izdanje 2.4.6

Budući da su sva polja platitelja neobvezna, gumb „Primatelj” u navigaciji koraka aktivan je već na početnom koraku. Klik na njega pokreće istu provjeru kao gumb „Nastavi”, a zatim otvara korak primatelja. Time se ne zaobilaze provjere formata eventualno unesenih podataka platitelja. Treći korak ostaje nedostupan dok se ne prođe validacija podataka primatelja. Poveznice koraka povezane su s odgovarajućim panelima atributom `aria-controls`, a dostupni sljedeći korak vizualno je označen u svijetloj i tamnoj temi.

## Razdvajanje browser autocompletea i lokalnog autocompletea – izdanje 2.4.7

Poštanski broj, mjesto, šifra namjene i model koriste prilagođene lokalne listbox kontrole. Na tim poljima postavljen je `autocomplete="off"` kako preglednik ne bi istodobno prikazivao vlastite spremljene prijedloge. Dodatno su isključeni automatska korekcija, automatska kapitalizacija i provjera pravopisa na poljima prilagođenog autocompletea.

## Naziv odredišnog poštanskog ureda – izdanje 2.4.7

Naziv ureda izvodi se iz izričitog polja `nazivPu` u službenom skupu „Naselje i odredišni poštanski ured”, a ne iz naziva naselja. Za jedan poštanski broj grupiraju se zapisi i bira najčešći službeni naziv ureda. Zasebni popis poštanskih ureda nadopunjuje samo brojeve koji nedostaju u skupu naselja; ne smije nadjačati eksplicitnu vezu `brojPu` / `nazivPu`.

Provjeren je primjer `48306`: Hrvatska pošta prikazuje ured „48306 SOKOLOVAC”, dok je „Grdak” jedno od naselja koja mu pripadaju. Zato se u polju poštanskog broja prikazuje „48306 — Sokolovac”, a u polju mjesta „Grdak — 48306”.


## Poštanski autocomplete i kontrola potpunosti – izdanje 2.4.8

- Poštanski broj i mjesto ostaju odvojeni pojmovi: prvo polje nudi odredišni poštanski ured, drugo stvarno naselje. Stari zapis naselja bez `postalOffice` ne smije se koristiti za stvaranje naziva ureda.
- Kratki brojčani upiti od jedne ili dvije znamenke prikazuju do 50 rezultata kako traženi ured ne bi bio odsječen zbog preniskog ograničenja; dulji upiti prikazuju najviše 12 rezultata. Popis ostaje ograničen visinom i pomiče se unutar izbornika.
- `install.sh` više ne objavljuje nepotpun indeks bez izričite razvojne opcije. Provjerava najmanje 500 ureda i kontrolne zapise `10000 — Zagreb` i `48306 — Sokolovac`. Ako kontrola ne prođe, objava se prekida prije sinkronizacije grana.


## Izdanje 2.4.9 – pouzdanost testova instalacije

Testovi integracije `install.sh` više ne ovise o lokalnom stanju poštanskog šifrarnika u paketu. Svaki scenarij priprema vlastite testne podatke. Tekstualne usporedbe normaliziraju ANSI escape sekvence kako bi rezultati bili jednaki u obojenom i neobojenom terminalu.


## Mobilno zaglavlje kartice i zaobljeni stepper – izdanje 2.4.10

Na uskim zaslonima prvi podređeni `div` unutar `.section-heading` sada smije se suziti (`min-width: 0; flex: 1 1 0`), dok `.section-icon` zadržava fiksnu širinu. Time se opis ne preklapa s oznakom `01`, a oznake `01`, `02` i `03` ostaju jednakih dimenzija u svim koracima.

Stepper je spojen s karticom obrasca. Aktivni gumb koristi `--surface` i `--card-border`, jednake vrijednosti kao sadržaj ispod njega. Za preglednike s podrškom za `clip-path: shape()` primijenjen je round-out oblik donjih kutova, s odvojenim rubnim i unutarnjim slojem pseudoelemenata. Za starije preglednike ostaje fallback s običnim zaobljenim gornjim kutovima. Ne mijenjaju se širine stupaca, dimenzije brojeva, padding ni veličine teksta.

Izvor tehnike: [Master.dev – Modern CSS Round-Out Tabs](https://blog.master.dev/modern-css-round-out-tabs/). Podrška za `shape()` potvrđena je u aktualnoj dokumentaciji [MDN-a](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/basic-shape/shape); budući da starije verzije preglednika možda ne podržavaju funkciju, CSS provjerava mogućnost pomoću `@supports` i zadržava fallback.


## Izdanje 2.4.11 – povezivanje vanjskih kutova i razmak tabova

- Dodane su klase `form-card--step-0`, `form-card--step-1` i `form-card--step-2` koje prate aktivni korak u obje inačice aplikacije.
- Za prvi korak uklanja se gornje lijevo zaobljenje obrasca, a za treći korak gornje desno. Drugi korak ne mijenja geometriju gornjih kutova.
- Mobilni stepper dobiva veći vodoravni padding kako tekst i broj ne bi izgledali priljubljeno uz bočne rubove aktivnog taba.
- Provjereno je da su React i statički CSS identični te da se klasa obrasca ažurira pri promjeni koraka.


## Izdanje 2.4.22 – navigacija, prikaz šifri i tabovi

Treći korak sada se može otvoriti klikom na njegov tab iz bilo kojeg prethodnog koraka, ali samo kada su svi preduvjeti valjani. Provjera prolazi redom kroz podatke platitelja i primatelja. Ako se pronađe pogreška, sučelje otvara pripadajući korak, prikazuje poruku i fokusira prvo nevaljano polje. Isto pravilo provodi se u React/Vite i statičkoj inačici.

Sva tri taba koriste zajedničku round-out geometriju, uključujući preglednike koji ne podržavaju CSS `shape()` — ondje fallback također zadržava jednake zaobljene gornje kutove i ravni donji rub. Razlikuju se samo boje stanja.

Statusna točka banke ostaje lijevo od tekstualnog bloka; dugačak naziv banke ili poruka prelama se unutar bloka, a ne ispod točke. Prijedlozi šifri namjene prikazuju kod i hrvatski naziv, no odabrana vrijednost i dalje je samo četveroslovni kod.


## Izdanje 2.4.21 – stabilno poravnanje oznaka i obvezna polja

Brojčana oznaka koraka više se ne centrira prema ukupnoj visini sadržaja zaglavlja. `.section-heading` koristi poravnanje uz gornji rub, pa oznake `01`, `02` i `03` ostaju na istoj vertikalnoj poziciji i kada se naslov prelama ili je sadržaj jednog koraka viši.

Dugi opis u prvom koraku uklonjen je. Obvezna polja sada imaju crvenu zvjezdicu uz naziv, a kratka legenda „* Obvezno polje” objašnjava oznaku. Polja bez zvjezdice neobvezna su; izvorni HTML/React atribut `required` ostaje na svim obveznim kontrolama. Promjena je usklađena u React i GitHub Pages inačici te u svijetloj i tamnoj temi.


## Izdanje 2.4.20 – puna vizualna širina aktivnog taba

Na mobilnoj snimci zaslona aktivni prvi tab izgledao je uži od preostala dva iako su svi Flexbox elementi imali jednaku širinu. Uzrok je bio u putanji `clip-path: shape()`: gornji lukovi prelazili su u okomite stranice pomaknute prema unutra za radijus zaobljenja. Zato je vidljiva bočna granica aktivnog taba bila uvučena s obje strane.

Putanja je izmijenjena tako da obje okomite stranice ostaju na koordinatama `x = 0` i `x = 100%`. Zaobljenje gornjih kutova i donji round-out lukovi ostaju, a mobilna vrijednost `--tab-bottom-girth` i dalje mijenja samo vertikalnu dubinu donjeg spoja. Time se vizualna širina aktivnog taba poklapa s njegovom Flexbox širinom i s lijevim/desnim rubom obrasca.

Regresijski test provjerava obje rubne koordinate, simetriju geometrije i podudarnost React CSS-a sa statičkom Pages inačicom. Testiranje CSS-a ne zamjenjuje završnu provjeru na fizičkom Pixelu 8 u Firefoxu.
