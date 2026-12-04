import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPostalPlaces, normalizeXmlKey } from '../scripts/postal-data-parser.js';

test('normalizira nazive XML polja s hrvatskim dijakriticima', () => {
  assert.equal(normalizeXmlKey('Poštanski broj'), 'postanskibroj');
  assert.equal(normalizeXmlKey('NAZIV_NASELJA'), 'nazivnaselja');
});

test('iz tipičnog XML objekta izdvaja sva naselja i pripadajuće poštanske brojeve', () => {
  const parsed = {
    NewDataSet: {
      Table: [
        { PBR: '10000', Naselje: 'Zagreb' },
        { PBR: '10000', Naselje: 'Zagreb - Donji Grad' },
        { PBR: '42220', Naselje: 'Novi Marof' },
        { PBR: '42220', Naselje: 'Oštrice' },
        { 'Poštanski broj': '32245', 'Naziv naselja': 'Trpinja' }
      ]
    }
  };
  const places = extractPostalPlaces(parsed);
  assert.equal(places.length, 5);
  assert.ok(places.some((item) => item.postalCode === '42220' && item.city === 'Novi Marof'));
  assert.ok(places.some((item) => item.postalCode === '42220' && item.city === 'Oštrice'));
  assert.ok(places.some((item) => item.postalCode === '32245' && item.city === 'Trpinja'));
});

test('uklanja duplikate istog para, ali čuva različita naselja s istim poštanskim brojem', () => {
  const parsed = {
    Table: [
      { PBR: '42220', Naselje: 'Novi Marof' },
      { PBR: '42220', Naselje: 'Novi Marof' },
      { PBR: '42220', Naselje: 'Oštrice' }
    ]
  };
  assert.equal(extractPostalPlaces(parsed).length, 2);
});


test('prepoznaje stvarne nazive polja iz XML-a Hrvatske pošte: brojPu i naselje', () => {
  const parsed = {
    '?xml': { '@_version': '1.0', '@_encoding': 'utf-8' },
    mjestaRH: {
      totalCount: '6787',
      mjesto: [
        {
          '@_count': '1',
          id: '74853',
          brojPu: '47300',
          redBroj: '1',
          nazivPu: 'OGULIN',
          naselje: 'SVETI PETAR',
          zupanija: 'KARLOVAČKA'
        },
        {
          '@_count': '2',
          id: '74861',
          brojPu: '47300',
          redBroj: '2',
          nazivPu: 'OGULIN',
          naselje: 'SALOPEK SELO',
          zupanija: 'KARLOVAČKA'
        },
        {
          '@_count': '3',
          id: '74870',
          brojPu: '47300',
          redBroj: '3',
          nazivPu: 'OGULIN',
          naselje: 'SABLJAK SELO',
          zupanija: 'KARLOVAČKA'
        },
        {
          '@_count': '4',
          id: '74888',
          brojPu: '53250',
          redBroj: '4',
          nazivPu: 'DONJI LAPAC',
          naselje: 'BORIČEVAC',
          zupanija: 'LIČKO-SENJSKA'
        }
      ]
    }
  };

  const places = extractPostalPlaces(parsed);
  assert.equal(places.length, 4);
  assert.ok(places.some((item) => item.postalCode === '47300' && item.city === 'SVETI PETAR'));
  assert.ok(places.some((item) => item.postalCode === '47300' && item.city === 'SALOPEK SELO'));
  assert.ok(places.some((item) => item.postalCode === '47300' && item.city === 'SABLJAK SELO'));
  assert.ok(places.some((item) => item.postalCode === '53250' && item.city === 'BORIČEVAC'));
});
