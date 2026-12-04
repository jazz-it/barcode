import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPostalOffices, extractPostalPlaces, normalizeXmlKey } from '../scripts/postal-data-parser.js';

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

test('iz službenih polja brojPu, nazivPu i naselje odvaja ured od naselja', () => {
  const parsed = {
    '?xml': { '@_version': '1.0', '@_encoding': 'utf-8' },
    mjestaRH: {
      totalCount: '6787',
      mjesto: [
        { '@_count': '1', id: '1', brojPu: '20207', redBroj: '1', nazivPu: 'MLINI', naselje: 'MLINI', zupanija: 'DUBROVAČKO-NERETVANSKA' },
        { '@_count': '2', id: '2', brojPu: '20207', redBroj: '2', nazivPu: 'MLINI', naselje: 'PLAT', zupanija: 'DUBROVAČKO-NERETVANSKA' },
        { '@_count': '3', id: '3', brojPu: '20207', redBroj: '3', nazivPu: 'MLINI', naselje: 'SREBRENO', zupanija: 'DUBROVAČKO-NERETVANSKA' },
        { '@_count': '4', id: '4', brojPu: '10000', redBroj: '4', nazivPu: 'ZAGREB', naselje: 'ZAGREB-DONJI GRAD', zupanija: 'GRAD ZAGREB' }
      ]
    }
  };

  const places = extractPostalPlaces(parsed);
  assert.equal(places.length, 4);
  assert.ok(places.some((item) => item.postalCode === '20207' && item.city === 'Mlini' && item.postalOffice === 'Mlini'));
  assert.ok(places.some((item) => item.postalCode === '20207' && item.city === 'Plat' && item.postalOffice === 'Mlini'));
  assert.ok(places.some((item) => item.postalCode === '20207' && item.city === 'Srebreno' && item.postalOffice === 'Mlini'));
  assert.ok(places.some((item) => item.postalCode === '10000' && item.city === 'Zagreb-Donji Grad' && item.postalOffice === 'Zagreb'));
});


test('iz zasebnog XML popisa izdvaja poštanske urede, lokalitet i adresu', () => {
  const parsed = {
    postanskiUrediRH: {
      postanskiUred: [
        { brojPu: '10000', nazivPu: 'ZAGREB', mjesto: 'ZAGREB', adresa: 'BRANIMIROVA 4' },
        { brojPu: '20207', nazivPu: 'MLINI', mjesto: 'MLINI', adresa: 'ŠETALIŠTE DR. FRANJA TUĐMANA 1' }
      ]
    }
  };
  const offices = extractPostalOffices(parsed);
  assert.equal(offices.length, 2);
  assert.deepEqual(offices[0], {
    postalCode: '10000', postalOffice: 'Zagreb', city: 'Zagreb', address: 'BRANIMIROVA 4'
  });
  assert.deepEqual(offices[1], {
    postalCode: '20207', postalOffice: 'Mlini', city: 'Mlini', address: 'ŠETALIŠTE DR. FRANJA TUĐMANA 1'
  });
});

test('zasebni imenik ureda prepoznaje i kraće nazive polja', () => {
  const parsed = {
    DataSet: {
      Table: [
        { PBR: '42220', Naziv: 'NOVI MAROF', Mjesto: 'NOVI MAROF', Adresa: 'GLAVNA 1' }
      ]
    }
  };
  assert.deepEqual(extractPostalOffices(parsed), [{
    postalCode: '42220',
    postalOffice: 'Novi Marof',
    city: 'Novi Marof',
    address: 'GLAVNA 1'
  }]);
});


test('službeni zapis Hrvatske pošte povezuje Grdak s uredom 48306 Sokolovac', () => {
  const parsed = {
    mjestaRH: {
      totalCount: '6787',
      mjesto: [
        { id: '1', brojPu: '48306', redBroj: '1', nazivPu: 'SOKOLOVAC', naselje: 'GRDAK', zupanija: 'KOPRIVNIČKO-KRIŽEVAČKA' },
        { id: '2', brojPu: '48306', redBroj: '2', nazivPu: 'SOKOLOVAC', naselje: 'SOKOLOVAC', zupanija: 'KOPRIVNIČKO-KRIŽEVAČKA' }
      ]
    }
  };
  const places = extractPostalPlaces(parsed);
  assert.ok(places.some((place) => place.postalCode === '48306' && place.city === 'Grdak' && place.postalOffice === 'Sokolovac'));
  assert.ok(places.some((place) => place.postalCode === '48306' && place.city === 'Sokolovac' && place.postalOffice === 'Sokolovac'));
});

test('ne koristi naziv naselja kao zamjenski naziv ureda ako XML nema nazivPu', () => {
  const parsed = {
    mjestaRH: {
      mjesto: [
        { brojPu: '48306', naselje: 'GRDAK', zupanija: 'KOPRIVNIČKO-KRIŽEVAČKA' }
      ]
    }
  };
  const places = extractPostalPlaces(parsed);
  assert.equal(places.length, 1);
  assert.equal(places[0].city, 'Grdak');
  assert.equal(places[0].postalOffice, undefined);
});


test('primarni XML nosi oba kontrolna poštanska ureda potrebna za provjeru objave', () => {
  const parsed = {
    mjestaRH: {
      totalCount: '6787',
      mjesto: [
        { brojPu: '10000', nazivPu: 'ZAGREB', naselje: 'ZAGREB-DONJI GRAD' },
        { brojPu: '48306', nazivPu: 'SOKOLOVAC', naselje: 'GRDAK' },
        { brojPu: '48306', nazivPu: 'SOKOLOVAC', naselje: 'SOKOLOVAC' }
      ]
    }
  };
  const places = extractPostalPlaces(parsed);
  assert.ok(places.some((place) => place.postalCode === '10000' && place.postalOffice === 'Zagreb'));
  assert.ok(places.some((place) => place.postalCode === '48306' && place.postalOffice === 'Sokolovac'));
});
