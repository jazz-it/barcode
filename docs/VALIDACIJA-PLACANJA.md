# Validacija podataka za HUB3A

Ovaj dokument opisuje pravila koja aplikacija provodi prije generiranja PDF417 zapisa. Primarni izvor za strukturu barkoda jest HUB-ova specifikacija „Uputa o upotrebi PDF417 2D barkoda na papirnatim nalozima za plaćanje u domaćem platnom prometu (obrazac HUB3A)”, verzija 6, rujan 2022. Za modele i kontrolne znamenke koristi se HUB/FINA-in „Jedinstveni pregled osnovnih modela poziva na broj”, s primjenom od 1. travnja 2022.

## HUB3A zapis

Zapis sadržava 14 redaka odvojenih znakom LF (`\n`):

1. zaglavlje `HRVHUB30`
2. valuta `EUR`
3. iznos u centima, desno poravnat nulama na ukupno 15 znamenaka
4. naziv platitelja
5. adresa platitelja
6. poštanski broj i mjesto platitelja
7. naziv primatelja
8. adresa primatelja
9. poštanski broj i mjesto primatelja
10. IBAN primatelja
11. model poziva na broj
12. poziv na broj
13. četveroslovna šifra namjene
14. opis plaćanja

Na kraju zapisa dodaje se završni LF. Kodna stranica teksta je UTF-8. Polja se ne dopunjuju do maksimalne duljine; iznos je iznimka i popunjava se vodećim nulama. Nije dopušteno automatski kratiti tekst jer bi se time mogla promijeniti svrha naloga.

**Minimalne duljine tekstualnih polja aplikacijsko su UX pravilo, a ne minimalne duljine propisane HUB3A specifikacijom.** Naziv platitelja i primatelja mora imati najmanje 2 znaka, adresa platitelja i primatelja najmanje 3, a mjesto najmanje 2 znaka. Opis plaćanja prihvaća najmanje 3 znaka. Ta se pravila primjenjuju i na neobvezna polja platitelja ako korisnik u njih nešto upiše; potpuno prazna neobvezna polja ostaju dopuštena. Iznos može biti `1` EUR, a poziv na broj zadržava minimum koji proizlazi iz odabranog modela (primjerice, HR00 dopušta jednu znamenku).

**Podaci o platitelju (retci 4–6) neobvezni su.** Mogu ostati potpuno prazni. Ako je unesen samo dio podataka, provjerava se ispravnost unesenih vrijednosti; poštanski broj i mjesto mogu biti oba prazna, a ako se unese samo jedno od njih, provjerava se samostalno. Ako su uneseni oba, provjerava se njihova međusobna usklađenost kada je kombinacija poznata u lokalnom šifrarniku. Podaci primatelja i plaćanja ostaju obvezni prema pravilima aplikacije.

## Hrvatski IBAN i bankovni vodeći broj

Prema konstrukciji koju propisuje HNB, hrvatski IBAN ima 21 znak: `HR`, dvije kontrolne znamenke, sedmeroznamenkasti vodeći broj institucije i deset znamenaka računa. Aplikacija provjerava strukturu i kontrolne znamenke algoritmom MOD 97-10. Nakon uspješne provjere iz znakova 5–11 izdvaja VBDI i traži banku u lokalnom `banks.json`.

VBDI nije zasebno polje HUB3A zapisa. Zato ga aplikacija ne traži kao dodatni obvezni podatak niti ga serijalizira u barkod; prikazuje ga kao informaciju izvedenu iz IBAN-a. Ako vodeći broj nije u lokalnom šifrarniku, IBAN i dalje može biti strukturno ispravan, ali aplikacija neće prikazati naziv banke.

## Modeli poziva na broj

Sadržaj poziva upisuje se kao jedan do tri numerička dijela, odvojena crticom (`P1-P2-P3`), uz ukupno najviše 22 znaka uključujući crtice. Svaki podatak u generičkim modelima ograničen je na 12 znamenaka, osim kada specifikacija navodi drukčije. Aplikacija ne uklanja vodeće nule iz korisnikova unosa jer su one dio identifikatora; za modele koji propisuju poseban raspored, provjerava i dopušten način rastavljanja.

Podržani su sljedeći modeli:

| Model | Pravilo koje se provjerava |
|---|---|
| HR00 | 1–3 numerička dijela, bez kontrolne znamenke |
| HR01 | jedna kontrolna znamenka za spojeni sadržaj P1+P2+P3, MOD11INI |
| HR02 | zasebna kontrolna znamenka za P2 i P3, MOD11INI |
| HR03 | zasebna kontrolna znamenka za svaki upisani dio, MOD11INI |
| HR04 | kontrolna znamenka za P1 i P3, MOD11INI |
| HR05 | kontrolna znamenka za P1, MOD11INI; ako je P2 OIB od 11 znamenaka, provjerava se ISO 7064 (11,10) |
| HR06 | zajednička kontrolna znamenka za P2 i P3, MOD11INI; kod tri dijela P3 ne smije počinjati nulom |
| HR07 | kontrolna znamenka za P2, MOD11INI |
| HR08 | zajednička kontrolna znamenka za P1+P2 i zasebna za P3, MOD11INI; P2 ne smije počinjati nulom |
| HR09 | zajednička kontrolna znamenka za P1+P2, MOD11INI; P2 ne smije počinjati nulom |
| HR10 | zasebna kontrolna znamenka za P1 i zajednička za P2+P3, MOD11INI; kod tri dijela P3 ne smije počinjati nulom |
| HR11 | zasebna kontrolna znamenka za P1 i P2, MOD11INI |
| HR12 | P1 ima točno 13 znamenaka; MOD11JMB |
| HR13 | P1 ima točno 10 znamenaka, počinje znamenkom 3; MOD11P7 |
| HR14 | P1 ima točno 10 znamenaka; MOD10ZB, algoritam naveden za ZABU |
| HR15 | P1 ima točno 8, a P2 točno 11 znamenaka; MOD10 za oba dijela; P3 nije dopušten |
| HR16 | obvezna su tri dijela duljine 5/4/8; P1 i P2 provjeravaju se MOD11INI |
| HR17 | kontrolna znamenka P1 prema ISO 7064 (11,10) |
| HR18 | kontrolna znamenka P1 prema MOD11P7 |
| HR99 | poziv na broj mora biti prazan |

### Kontrolni algoritmi

- **MOD11INI:** znamenke prije kontrolne znamenke ponderiraju se zdesna nalijevo, počevši ponderom 2; nakon pondera 7 niz se nastavlja od 2. Kontrolna znamenka je 0 za ostatak 0 ili 1, inače 11 minus ostatak.
- **MOD11JMB:** cijeli 13-znamenkasti podatak množi se zdesna nalijevo ponderima 1–7, a zatim 2–7 i tako ponavlja. Zbroj mora biti djeljiv s 11, a znamenke ne smiju sve biti jednake.
- **MOD11P7:** prva znamenka mora biti 3. Posljednja znamenka je kontrolna; preostale se zdesna nalijevo ponderiraju 2–7 u krug. Za ostatak 0 kontrolna znamenka je 5, za ostatak 1 je 0, inače 11 minus ostatak.
- **ISO 7064 (11,10):** provodi se iterativna provjera nad znamenkama slijeva nadesno; posljednja znamenka uspoređuje se s izračunatom kontrolnom znamenkom.
- **MOD10ZB:** znamenke prije kontrolne zdesna nalijevo izmjenično se množe s 1 i 2, počevši s 1. Ostatak zbroja pri dijeljenju s 10 kontrolna je znamenka.
- **MOD10 za HR15:** znamenke prije kontrolne zdesna nalijevo izmjenično se množe s 2 i 1, počevši s 2. Kontrolna znamenka jest 10 minus ostatak, odnosno 0 kada je ostatak 0.

## Namjerno izostavljeni posebni modeli

Aplikacija u odabiru nudi HR00–HR18 i HR99. HUB/FINA dokument obuhvaća i druge modele. Dio modela ograničen je na posebne vrste proračunskih prihoda i javnih davanja, isplatu osobnih primanja, naplatu naknada FINA-e ili uporabu u pojedinoj banci. Bez konteksta konkretnog prihoda, pripadajućih službenih šifrarnika i dodatnih pravila ne bi bilo sigurno nuditi ih kao univerzalni odabir.

Posebno: HR19 se koristi za određene FINA naknade; HR25, HR83 i HR84 predviđeni su za potrebe FINA-e; HR50 se koristi samo u PBZ-u. Modeli poput HR23–HR34 i HR62–HR69 imaju dodatna značenja polja i uvjete iz Naputka ili pripadajućih registara. Za takve uplate treba preuzeti model i poziv na broj s vjerodostojne upute primatelja, a ne zamijeniti ih generičkim modelom.

## Što validacija ne može dokazati

Provjera kontrolne znamenke dokazuje samo da su znamenke matematički sukladne algoritmu. Ne dokazuje da je broj dodijelio primatelj, da je poziv na broj vezan uz ispravnu fakturu ili obvezu, da je IBAN otvoren, aktivan ili pod kontrolom upisanog primatelja, niti da će banka izvršiti nalog. Prije plaćanja usporedite podatke s izvornim računom ili instrukcijama primatelja.


## Valuta HUB 3A

Za HUB 3A obrazac prihvaća se isključivo nacionalna valuta `EUR`. Aplikacija zato prikazuje nepromjenjivo polje `EUR` i validira ga prije serijalizacije. Unos drugih ISO 4217 oznaka, uključujući USD i povijesni HRK, odbija se. Izvor: HPB, *Uputa za popunjavanje naloga HUB 3 i HUB 3A u eurima*, odjeljak „Valuta plaćanja i iznos“: https://www.hpb.hr/UserDocsImages/poslovni-korisnici/2023/Uputa%20za%20popunjavanje%20naloga%20HUB3_Hub3a_euro.pdf.
