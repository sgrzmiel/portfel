#!/usr/bin/env node
// Użycie: node tools/check.js [ścieżka/do/data.js]   (domyślnie demo/data.js)
// Nie wypisuje kwot. Plik danych jest wykonywany jak kod, więc sprawdzaj tylko własne pliki.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { validate } = require('../validate.js');

const file = process.argv[2] || path.join(__dirname, '..', 'demo', 'data.js');
let data;
try {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { timeout: 2000 });
  data = sandbox.window.PORTFEL_DATA;
} catch (e) {
  console.error('Nie można wczytać pliku: ' + e.name + (e.code ? ' ' + e.code : ''));
  process.exit(1);
}
const { errors, warnings } = validate(data);
errors.forEach(m => console.error('BŁĄD  ' + m));
warnings.forEach(m => console.warn('UWAGA ' + m));
if (errors.length) process.exit(1);
console.log('OK: ' + data.snapshots.length + ' odczytów, ostatni ' + data.snapshots[data.snapshots.length - 1].date);
