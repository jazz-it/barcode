import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Izvorna PDF417 biblioteka napisana je kao klasična skripta za preglednik.
 * VM kontekst omogućuje provjeru stvarnog algoritma bez DOM-a ili dodatnih paketa.
 */
test('PDF417 biblioteka generira matricu za UTF-8 HUB3A zapis', () => {
  const context = vm.createContext({
    TextEncoder,
    Uint8Array,
    console,
    Math,
    Array,
    String,
    Number,
    Object,
    RegExp,
    Date,
    Error,
    parseInt,
    isNaN,
    isFinite
  });

  for (const relativePath of ['public/js/libbcmath.js', 'public/js/bcmath.js', 'public/js/pdf417.js']) {
    const source = fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
    vm.runInContext(source, context, { filename: relativePath });
  }

  const record = [
    'HRVHUB30', 'EUR', '000000000012550', 'IVAN HORVAT', 'ILICA 1',
    '10000 ZAGREB', 'PRIMATELJ D.O.O.', 'VUKOVARSKA 10', '21000 SPLIT',
    'HR8823600001000000013', 'HR00', '12345-67890', 'COST', 'UPLATA RAČUNA 123'
  ].join('\n') + '\n';
  const bytes = new TextEncoder().encode(record);
  const byteString = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  let paintedModules = 0;
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      scale: () => {},
      fillRect: () => { paintedModules += 1; }
    })
  };

  context.PDF417.draw(byteString, canvas, 3, 4, 1, 9);

  assert.equal(canvas.width, 226, 'simbol treba imati devet podatkovnih stupaca');
  assert.ok(canvas.height >= 13 && canvas.height <= 274, 'visina mora biti unutar PDF417 granica');
  assert.ok(paintedModules > 1000, 'matrica mora sadržavati nacrtane tamne module');
  assert.equal(context.PDF417.ROWHEIGHT, 3);
});


test('PDF417 PNG dobiva četverostruku izvornu rezoluciju, neovisno o DPR-u uređaja', () => {
  const context = vm.createContext({ TextEncoder, Uint8Array, console, Math, Array, String, Number, Object, RegExp, Date, Error, parseInt, isNaN, isFinite });
  for (const relativePath of ['public/js/libbcmath.js', 'public/js/bcmath.js', 'public/js/pdf417.js']) {
    const source = fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
    vm.runInContext(source, context, { filename: relativePath });
  }
  const record = 'HRVHUB30\nEUR\n000000000012550\nIVAN HORVAT\nILICA 1\n10000 ZAGREB\nPRIMATELJ D.O.O.\nVUKOVARSKA 10\n21000 SPLIT\nHR8823600001000000013\nHR00\n12345-67890\nCOST\nUPLATA RAČUNA 123\n';
  const bytes = new TextEncoder().encode(record);
  const byteString = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  const canvas = { width: 0, height: 0, getContext: () => ({ scale: () => {}, fillRect: () => {} }) };
  context.PDF417.draw(byteString, canvas, 3, 4, 4, 9);
  assert.equal(canvas.width, 904, 'širina mora biti 4 × osnovnih 226 piksela');
  assert.ok(canvas.height >= 4 * 13, 'visina mora biti najmanje četiri puta veća od osnovne');
});
