import test from 'node:test';
import assert from 'node:assert/strict';
import banks from '../src/data/banks.json' with { type: 'json' };
import postalPlaces from '../src/data/postal-places.json' with { type: 'json' };
import { PURPOSE_CODES } from '../src/data/purpose-codes.js';
import {
  buildHub3ARecord,
  HUB3A_CURRENCIES,
  validateStepThree,
  validateStepOne,
  validateStepTwo,
  validateHubText,
  formatCroatianCharacterNoun,
  findBankByIban,
  getBankRecognition,
  parseEuroAmount,
  validateCroatianIban,
  validateReference,
  validatePostalPair
} from '../src/lib/validation.js';

const VALID_FORM = {
  payerName: 'Ivan Horvat',
  payerAddress: 'Ilica 1',
  payerPostalCode: '10000',
  payerCity: 'Zagreb',
  recipientName: 'Primatelj d.o.o.',
  recipientAddress: 'Vukovarska 10',
  recipientPostalCode: '21000',
  recipientCity: 'Split',
  iban: 'HR8823600001000000013',
  amount: '125,50',
  currency: 'EUR',
  purposeCode: 'COST',
  model: 'HR00',
  reference: '12345-67890',
  description: 'Uplata računa 123'
};

test('validira hrvatski IBAN prema MOD 97-10', () => {
  assert.equal(validateCroatianIban(VALID_FORM.iban).valid, true);
  assert.equal(validateCroatianIban('HR8823600001000000014').valid, false);
  assert.equal(validateCroatianIban('DE89370400440532013000').valid, false);
});

test('iz IBAN-a prepoznaje sedmeroznamenkasti VBDI', () => {
  assert.equal(findBankByIban(VALID_FORM.iban, banks)?.code, '2360000');
  assert.equal(findBankByIban(VALID_FORM.iban, banks)?.name, 'Zagrebačka banka d.d.');
});

test('pretvara EUR iznos u centi bez floating-point pogrešaka', () => {
  assert.equal(parseEuroAmount('125,50').cents, '000000000012550');
  assert.equal(parseEuroAmount('1.234,56').cents, '000000000123456');
  assert.equal(parseEuroAmount('1234.56').cents, '000000000123456');
  assert.equal(parseEuroAmount('1.234.567').cents, '000000123456700');
  assert.equal(parseEuroAmount('0,00').valid, false);
  assert.equal(parseEuroAmount('12,345').valid, false);
});

test('HR00 prihvaća do tri numerička podatka bez kontrolne znamenke', () => {
  assert.equal(validateReference('HR00', '123-456-789').valid, true);
  assert.equal(validateReference('HR00', '123-AB').valid, false);
  assert.equal(validateReference('HR00', '1--2').valid, false);
});

test('HR01 provjerava jednu kontrolnu znamenku nad cijelim sadržajem', () => {
  assert.equal(validateReference('HR01', '334445556669').valid, true);
  assert.equal(validateReference('HR01', '334445556668').valid, false);
});

test('HR12 provjerava 13-znamenkasti JMB algoritam', () => {
  assert.equal(validateReference('HR12', '2004940339319').valid, true);
  assert.equal(validateReference('HR12', '2004940339318').valid, false);
});

test('HR13 i HR14 provjeravaju specifične kontrolne znamenke', () => {
  assert.equal(validateReference('HR13', '3456789012').valid, true);
  assert.equal(validateReference('HR14', '2233445568').valid, true);
  assert.equal(validateReference('HR14', '2233445567').valid, false);
});

test('HR15 i HR16 odbijaju neodgovarajuće duljine polja', () => {
  assert.equal(validateReference('HR15', '1234567-12345678901').valid, false);
  assert.equal(validateReference('HR16', '12345-1234-12345678').valid, false);
});

test('modeli HR06, HR08, HR09 i HR10 odbijaju nevaljano rastavljanje s vodećom nulom', () => {
  assert.equal(validateReference('HR06', '123456-123-012').code, 'leading-zero');
  assert.equal(validateReference('HR08', '123456-0123').code, 'leading-zero');
  assert.equal(validateReference('HR09', '123456-0123').code, 'leading-zero');
  assert.equal(validateReference('HR10', '123456-123-012').code, 'leading-zero');
});

test('HR15 provjerava fiksnu duljinu i MOD10 za oba podatka', () => {
  const withCheckDigit = (base) => {
    let sum = 0;
    let weight = 2;
    for (let index = base.length - 1; index >= 0; index -= 1) {
      sum += Number(base[index]) * weight;
      weight = weight === 2 ? 1 : 2;
    }
    const remainder = sum % 10;
    return `${base}${remainder === 0 ? 0 : 10 - remainder}`;
  };
  const valid = `${withCheckDigit('1234567')}-${withCheckDigit('1234567890')}`;
  assert.equal(validateReference('HR15', valid).valid, true);
  assert.equal(validateReference('HR15', `${valid.slice(0, -1)}9`).valid, false);
});

test('HR99 zahtijeva prazan poziv na broj', () => {
  assert.equal(validateReference('HR99', '').valid, true);
  assert.equal(validateReference('HR99', '1').valid, false);
});

test('HUB3A prihvaća samo EUR i odbija druge valute prije generiranja', () => {
  assert.deepEqual(HUB3A_CURRENCIES, ['EUR']);
  assert.deepEqual(validateStepThree({ ...VALID_FORM, currency: 'EUR' }).currency, undefined);
  assert.equal(validateStepThree({ ...VALID_FORM, currency: 'eur' }).currency, undefined);
  assert.match(validateStepThree({ ...VALID_FORM, currency: 'USD' }).currency, /samo valuta EUR/);
  assert.match(validateStepThree({ ...VALID_FORM, currency: '' }).currency, /samo valuta EUR/);
  assert.throws(() => buildHub3ARecord({ ...VALID_FORM, currency: 'USD' }), /neispravne/);
});

test('HUB3A zapis sadrži 14 redaka, EUR i iznos u centima', () => {
  const record = buildHub3ARecord(VALID_FORM);
  const lines = record.trimEnd().split('\n');
  assert.equal(lines.length, 14);
  assert.equal(lines[0], 'HRVHUB30');
  assert.equal(lines[1], 'EUR');
  assert.equal(lines[2], '000000000012550');
  assert.equal(lines[9], VALID_FORM.iban);
  assert.equal(lines.at(-1), 'UPLATA RAČUNA 123');
  assert.equal(record.endsWith('\n'), true);
});

test('ne dopušta generiranje zapisa s pogrešnim modelom/pozivom na broj', () => {
  assert.throws(() => buildHub3ARecord({ ...VALID_FORM, model: 'HR01', reference: '123456' }), /neispravne/);
});

test('šifra namjene mora pripadati lokalnom ISO 20022 popisu', () => {
  assert.ok(PURPOSE_CODES.includes('COST'));
  assert.equal(validateStepThree({ ...VALID_FORM, purposeCode: 'COST' }).purposeCode, undefined);
  assert.match(validateStepThree({ ...VALID_FORM, purposeCode: 'XXXX' }).purposeCode, /iz popisa/);
  assert.throws(() => buildHub3ARecord({ ...VALID_FORM, purposeCode: 'XXXX' }), /neispravne/);
});

test('nepoznati model prijavljuje pogrešku na polju modela, ne na pozivu na broj', () => {
  const errors = validateStepThree({ ...VALID_FORM, model: 'ZZ99', reference: '12345' });
  assert.match(errors.model, /podržani model/);
  assert.equal(errors.reference, undefined);
});

test('HR99 uklanja obvezu poziva na broj, a dodatni broj nije dopušten', () => {
  assert.equal(validateStepThree({ ...VALID_FORM, model: 'HR99', reference: '' }).reference, undefined);
  assert.match(validateStepThree({ ...VALID_FORM, model: 'HR99', reference: '1' }).reference, /ne dopušta/);
});

test('poznat poštanski broj ne može se kombinirati s drugim poznatim mjestom', () => {
  assert.equal(validateStepOne({ ...VALID_FORM }, postalPlaces).payerPostalCode, undefined);
  const errors = validateStepOne({ ...VALID_FORM, payerCity: 'Split' }, postalPlaces);
  assert.match(errors.payerPostalCode, /ne odgovaraju/);
});

test('lokalni početni poštanski šifrarnik ima ispravan format', () => {
  assert.ok(postalPlaces.length >= 50);
  assert.ok(postalPlaces.every((item) => /^\d{5}$/.test(item.postalCode) && item.city));
  assert.ok(postalPlaces.some((item) => item.postalCode === '42220' && item.city === 'Novi Marof'));
});


test('status banke je narančast do 11 znakova, a zatim zeleni ili crveni prema VBDI-ju', () => {
  assert.equal(getBankRecognition('', banks).status, 'empty');
  assert.deepEqual(getBankRecognition('HR88236000', banks), { status: 'pending', bank: null, remaining: 1 });
  assert.equal(getBankRecognition('HR882360000', banks).status, 'recognized');
  assert.equal(getBankRecognition('HR881234567', banks).status, 'unknown');
});

test('ručni unos manjeg mjesta koje još nije u lokalnom šifrarniku nije blokiran', () => {
  const manuallyEntered = {
    ...VALID_FORM,
    payerPostalCode: '42220',
    payerCity: 'Oštrice'
  };
  assert.equal(validateStepOne(manuallyEntered, postalPlaces).payerPostalCode, undefined);
});


test('poznaje i naziv odredišnog poštanskog ureda kao valjanu oznaku mjesta', () => {
  const known = [
    { postalCode: '20207', city: 'Plat', postalOffice: 'Mlini' },
    { postalCode: '20207', city: 'Srebreno', postalOffice: 'Mlini' },
    { postalCode: '10000', city: 'Zagreb-Donji Grad', postalOffice: 'Zagreb' }
  ];
  assert.equal(validatePostalPair('20207', 'Mlini', known), '');
  assert.equal(validatePostalPair('20207', 'Plat', known), '');
  assert.equal(validatePostalPair('10000', 'Zagreb', known), '');
  assert.match(validatePostalPair('20207', 'Zagreb', known), /ne odgovaraju poznatoj kombinaciji/);
});


test('sva polja platitelja su neobvezna', () => {
  const form = {
    ...VALID_FORM,
    payerName: '',
    payerAddress: '',
    payerPostalCode: '',
    payerCity: ''
  };
  assert.deepEqual(validateStepOne(form, postalPlaces), {});
  const record = buildHub3ARecord(form);
  const lines = record.trimEnd().split('\n');
  assert.equal(lines[3], '');
  assert.equal(lines[4], '');
  assert.equal(lines[5], '');
});

test('neobvezni podaci platitelja provjeravaju se samo ako su uneseni', () => {
  assert.deepEqual(validateStepOne({ ...VALID_FORM, payerName: '', payerAddress: '' }, postalPlaces), {});
  assert.deepEqual(validateStepOne({ ...VALID_FORM, payerPostalCode: '10000', payerCity: '' }, postalPlaces), {});
  assert.deepEqual(validateStepOne({ ...VALID_FORM, payerPostalCode: '', payerCity: 'Zagreb' }, postalPlaces), {});
  assert.match(validateStepOne({ ...VALID_FORM, payerPostalCode: '1000', payerCity: '' }, postalPlaces).payerPostalCode, /5 znamenaka/);
});

test('hrvatsko sklanjanje riječi znak ispravno pokriva jedninu, dvojinu, množinu i iznimke 11–14', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 11, 12, 14, 21, 22, 25].map(formatCroatianCharacterNoun), [
    'znak', 'znaka', 'znaka', 'znaka', 'znakova', 'znakova', 'znakova', 'znakova', 'znak', 'znaka', 'znakova'
  ]);
});

test('minimalne duljine tekstualnih polja prikazuju gramatički ispravnu poruku', () => {
  assert.equal(validateHubText('', 30, 'Polje', { minLength: 1 }), 'Polje: unesite najmanje 1 znak.');
  assert.equal(validateHubText('A', 30, 'Polje', { minLength: 2 }), 'Polje: unesite najmanje 2 znaka.');
  assert.equal(validateHubText('AB', 30, 'Polje', { minLength: 3 }), 'Polje: unesite najmanje 3 znaka.');
  assert.equal(validateHubText('ABCD', 30, 'Polje', { minLength: 5 }), 'Polje: unesite najmanje 5 znakova.');
  assert.equal(validateHubText('A'.repeat(11), 30, 'Polje', { minLength: 12 }), 'Polje: unesite najmanje 12 znakova.');
  assert.equal(validateHubText('A'.repeat(20), 30, 'Polje', { minLength: 21 }), 'Polje: unesite najmanje 21 znak.');
  assert.equal(validateHubText('A'.repeat(21), 30, 'Polje', { minLength: 22 }), 'Polje: unesite najmanje 22 znaka.');
  assert.equal(validateHubText('A'.repeat(22), 30, 'Polje', { minLength: 22 }), '');
});

test('obvezni tekstualni podaci primatelja traže najmanje 2 znaka za naziv i 3 za adresu', () => {
  const shortName = validateStepTwo({ ...VALID_FORM, recipientName: 'A' }, postalPlaces);
  assert.equal(shortName.recipientName, 'Ime i prezime / naziv primatelja: unesite najmanje 2 znaka.');

  const shortAddress = validateStepTwo({ ...VALID_FORM, recipientAddress: 'A1' }, postalPlaces);
  assert.equal(shortAddress.recipientAddress, 'Adresa primatelja: unesite najmanje 3 znaka.');

  assert.equal(validateStepTwo({ ...VALID_FORM, recipientName: 'AB', recipientAddress: 'A 1' }, postalPlaces).recipientName, undefined);
  assert.equal(validateStepTwo({ ...VALID_FORM, recipientName: 'AB', recipientAddress: 'A 1' }, postalPlaces).recipientAddress, undefined);
});

test('neobvezni podaci platitelja validiraju minimalnu duljinu samo ako su uneseni', () => {
  assert.deepEqual(validateStepOne({ ...VALID_FORM, payerName: '', payerAddress: '' }, postalPlaces), {});

  const shortName = validateStepOne({ ...VALID_FORM, payerName: 'A' }, postalPlaces);
  assert.equal(shortName.payerName, 'Ime i prezime / naziv platitelja: unesite najmanje 2 znaka.');

  const shortAddress = validateStepOne({ ...VALID_FORM, payerAddress: 'A1' }, postalPlaces);
  assert.equal(shortAddress.payerAddress, 'Adresa platitelja: unesite najmanje 3 znaka.');

  const shortCity = validateStepOne({ ...VALID_FORM, payerPostalCode: '', payerCity: 'X' }, postalPlaces);
  assert.equal(shortCity.payerCity, 'Mjesto platitelja: unesite najmanje 2 znaka.');

  assert.equal(validateStepOne({ ...VALID_FORM, payerName: 'AB', payerAddress: 'A 1', payerCity: 'XY' }, postalPlaces).payerName, undefined);
});

test('mjesto primatelja mora imati barem 2 znaka, neovisno o duljini poštanskog broja', () => {
  assert.equal(validatePostalPair('10000', 'X'), 'Mjesto: unesite najmanje 2 znaka.');
  assert.match(validateStepTwo({ ...VALID_FORM, recipientCity: 'X' }, postalPlaces).recipientCity, /najmanje 2 znaka/);
});

test('opis plaćanja prihvaća 3 znaka, a iznos i HR00 poziv na broj zadržavaju legitimni minimum od 1', () => {
  assert.equal(validateStepThree({ ...VALID_FORM, description: 'Da' }).description, 'Opis plaćanja: unesite najmanje 3 znaka.');
  assert.equal(validateStepThree({ ...VALID_FORM, description: 'Dar', amount: '1', reference: '1' }).description, undefined);
  assert.equal(validateStepThree({ ...VALID_FORM, description: 'Dar', amount: '1', reference: '1' }).amount, undefined);
  assert.equal(validateStepThree({ ...VALID_FORM, description: 'Dar', amount: '1', reference: '1' }).reference, undefined);
});
