import test from 'node:test';
import assert from 'node:assert/strict';
import { pasToe, LEEG, SOORTEN, Fout } from '../lib/taken.js';

// Vaste tijd: zaterdag 5 december 2026, 's middags (Brussel).
const nu = new Date('2026-12-05T12:00:00Z');
const dagen = (n) => new Date(nu.getTime() + n * 86400000);

const fout = (fn, status, tekst) =>
  assert.throws(fn, (e) => e instanceof Fout && e.status === status && (!tekst || tekst.test(e.message)));

const nieuweRit = (staat, rit, extra = {}) => pasToe(staat, { op: 'ritNieuw', rit, ...extra }, nu);

test('LEEG heeft drie lege lijsten', () => {
  assert.deepEqual(LEEG, { taken: [], ritten: [], adressen: [] });
});

test('ritNieuw: velden ingekort en standaardwaarden', () => {
  const staat = nieuweRit(LEEG, {
    soort: 'brengen', datum: '2026-12-07', uur: '09:30', klant: '  Janssens  ', adres: 'Kerkstraat 1, 2140 Borgerhout',
    telefoon: '0470 12 34 56', wat: '3 zakken strijk', notitie: 'bellen bij aankomst',
    id: 'zelf', klaarOp: 'x', volgorde: 99, gemaaktOp: 'x', extra: 'weg',
  });
  assert.equal(staat.ritten.length, 1);
  const r = staat.ritten[0];
  assert.match(r.id, /^r/);
  assert.notEqual(r.id, 'zelf');
  assert.equal(r.soort, 'brengen');
  assert.equal(r.datum, '2026-12-07');
  assert.equal(r.uur, '09:30');
  assert.equal(r.klant, 'Janssens');
  assert.equal(r.telefoon, '0470 12 34 56');
  assert.equal(r.wat, '3 zakken strijk');
  assert.equal(r.notitie, 'bellen bij aankomst');
  assert.equal(r.volgorde, 0);
  assert.equal(r.gemaaktOp, nu.toISOString());
  assert.equal(r.klaarOp, '');
  assert.ok(!('extra' in r));
  assert.deepEqual(staat.adressen, [], 'niet onthouden zonder vinkje');

  const lang = nieuweRit(LEEG, {
    soort: 'iets', datum: '2026-12-07', uur: '25:00', klant: 'k'.repeat(200), adres: 'a'.repeat(400),
    telefoon: '9'.repeat(50), wat: 'w'.repeat(500), notitie: 'n'.repeat(500),
  }).ritten[0];
  assert.equal(lang.soort, 'ophalen');
  assert.equal(lang.uur, '');
  assert.equal(lang.klant.length, 80);
  assert.equal(lang.adres.length, 160);
  assert.equal(lang.telefoon.length, 30);
  assert.equal(lang.wat.length, 300);
  assert.equal(lang.notitie.length, 300);

  const kaal = nieuweRit(LEEG, { datum: '2026-12-07', adres: 'Ergens 2' }).ritten[0];
  assert.equal(kaal.soort, 'ophalen');
  assert.equal(kaal.klant, '');
  assert.equal(kaal.uur, '');
});

test('ritNieuw: fouten', () => {
  fout(() => nieuweRit(LEEG, { klant: 'Peeters' }), 400, /dag/);
  fout(() => nieuweRit(LEEG, { klant: 'Peeters', datum: '' }), 400);
  fout(() => nieuweRit(LEEG, { klant: 'Peeters', datum: '07-12-2026' }), 400);
  fout(() => nieuweRit(LEEG, { klant: 'Peeters', datum: '2026-13-45' }), 400);
  fout(() => nieuweRit(LEEG, { klant: 'Peeters', datum: '2026-02-30' }), 400);
  fout(() => nieuweRit(LEEG, { datum: '2026-12-07', klant: '  ', adres: '' }), 400, /klant/);
  fout(() => pasToe(LEEG, { op: 'ritNieuw' }, nu), 400);
  fout(() => pasToe(LEEG, { op: 'ritNieuw', rit: 'tekst' }, nu), 400);
  fout(() => pasToe(LEEG, { op: 'ritNieuw', rit: null }, nu), 400);
});

test('ritNieuw: volgorde achteraan per dag', () => {
  let staat = nieuweRit(LEEG, { datum: '2026-12-07', klant: 'A' });
  staat = nieuweRit(staat, { datum: '2026-12-07', klant: 'B' });
  staat = nieuweRit(staat, { datum: '2026-12-08', klant: 'C' });
  staat = nieuweRit(staat, { datum: '2026-12-07', klant: 'D' });
  assert.deepEqual(staat.ritten.map((r) => [r.klant, r.volgorde]), [['A', 0], ['B', 1], ['C', 0], ['D', 2]]);
  assert.equal(new Set(staat.ritten.map((r) => r.id)).size, 4, 'unieke ids bij vaste tijd');
});

test('ritNieuw: maximum 500 ritten', () => {
  const ritten = Array.from({ length: 500 }, (_, i) => ({ id: 'r' + i, soort: 'ophalen', datum: '2026-12-07', klant: 'K' + i, klaarOp: '' }));
  fout(() => nieuweRit({ taken: [], ritten }, { datum: '2026-12-07', klant: 'Te veel' }), 400, /ritten/);
  fout(() => pasToe({ ritten }, { op: 'ritKopie', id: 'r0', datum: '2026-12-08' }, nu), 400);
});

test('ritWijzig: alleen meegegeven velden', () => {
  let staat = nieuweRit(LEEG, { soort: 'ophalen', datum: '2026-12-07', uur: '10:00', klant: 'Maes', adres: 'Straat 1', wat: 'hemden' });
  const id = staat.ritten[0].id;
  const gemaakt = staat.ritten[0].gemaaktOp;
  staat = pasToe(staat, { op: 'ritWijzig', id, rit: { wat: '  5 hemden ', uur: 'nee', id: 'anders', klaarOp: 'x' } }, dagen(1));
  const r = staat.ritten[0];
  assert.equal(r.id, id);
  assert.equal(r.wat, '5 hemden');
  assert.equal(r.uur, '', 'ongeldig uur wordt leeg');
  assert.equal(r.klant, 'Maes');
  assert.equal(r.adres, 'Straat 1');
  assert.equal(r.klaarOp, '');
  assert.equal(r.gemaaktOp, gemaakt);
  staat = pasToe(staat, { op: 'ritWijzig', id, rit: { soort: 'brengen' } }, nu);
  assert.equal(staat.ritten[0].soort, 'brengen');
});

test('ritWijzig: fouten en andere dag', () => {
  let staat = nieuweRit(LEEG, { datum: '2026-12-07', klant: 'A' });
  staat = nieuweRit(staat, { datum: '2026-12-08', klant: 'B' });
  staat = nieuweRit(staat, { datum: '2026-12-08', klant: 'C' });
  const [a] = staat.ritten;
  fout(() => pasToe(staat, { op: 'ritWijzig', id: 'bestaat-niet', rit: { klant: 'X' } }, nu), 404, /niet gevonden/);
  fout(() => pasToe(staat, { op: 'ritWijzig', id: a.id, rit: { datum: '' } }, nu), 400);
  fout(() => pasToe(staat, { op: 'ritWijzig', id: a.id, rit: { datum: '2026-02-31' } }, nu), 400);
  fout(() => pasToe(staat, { op: 'ritWijzig', id: a.id, rit: { klant: '' } }, nu), 400, /klant/);
  // Datum wijzigen: achteraan de nieuwe dag.
  staat = pasToe(staat, { op: 'ritWijzig', id: a.id, rit: { datum: '2026-12-08' } }, nu);
  const nieuw = staat.ritten.find((r) => r.id === a.id);
  assert.equal(nieuw.datum, '2026-12-08');
  assert.equal(nieuw.volgorde, 2);
  // Zelfde dag: volgorde blijft.
  staat = pasToe(staat, { op: 'ritWijzig', id: a.id, rit: { datum: '2026-12-08', notitie: 'x' } }, nu);
  assert.equal(staat.ritten.find((r) => r.id === a.id).volgorde, 2);
});

test('ritKlaar en terugzetten', () => {
  let staat = nieuweRit(LEEG, { datum: '2026-12-07', klant: 'A' });
  const id = staat.ritten[0].id;
  staat = pasToe(staat, { op: 'ritKlaar', id, klaar: true }, nu);
  assert.equal(staat.ritten[0].klaarOp, nu.toISOString());
  staat = pasToe(staat, { op: 'ritKlaar', id, klaar: false }, nu);
  assert.equal(staat.ritten[0].klaarOp, '');
  staat = pasToe(staat, { op: 'ritKlaar', id }, nu);
  assert.ok(staat.ritten[0].klaarOp);
  fout(() => pasToe(staat, { op: 'ritKlaar', id: 'x', klaar: true }, nu), 404);
});

test('ritWis', () => {
  let staat = nieuweRit(LEEG, { datum: '2026-12-07', klant: 'A' });
  staat = nieuweRit(staat, { datum: '2026-12-07', klant: 'B' });
  staat = pasToe(staat, { op: 'ritWis', id: staat.ritten[0].id }, nu);
  assert.deepEqual(staat.ritten.map((r) => r.klant), ['B']);
  fout(() => pasToe(staat, { op: 'ritWis', id: 'x' }, nu), 404);
  fout(() => pasToe(staat, { op: 'ritWis' }, nu), 404);
});

test('ritVolgorde: zet 0..n, negeert onbekende, dubbele en andere dagen', () => {
  let staat = LEEG;
  for (const k of ['A', 'B', 'C', 'D']) staat = nieuweRit(staat, { datum: '2026-12-07', klant: k });
  staat = nieuweRit(staat, { datum: '2026-12-08', klant: 'Andere dag' });
  const id = (k) => staat.ritten.find((r) => r.klant === k).id;
  const ander = staat.ritten.find((r) => r.klant === 'Andere dag');
  staat = pasToe(staat, { op: 'ritVolgorde', datum: '2026-12-07', ids: [id('C'), 'onbekend', id('A'), id('C'), ander.id] }, nu);
  const volg = Object.fromEntries(staat.ritten.map((r) => [r.klant, r.volgorde]));
  assert.deepEqual(volg, { C: 0, A: 1, B: 2, D: 3, 'Andere dag': 0 });
  assert.deepEqual(staat.ritten.find((r) => r.klant === 'Andere dag'), ander, 'andere dag onaangeroerd');
  // Geen array: niets stuk, gewoon hernummerd in de huidige volgorde.
  const zelfde = pasToe(staat, { op: 'ritVolgorde', datum: '2026-12-07', ids: 'x' }, nu);
  assert.deepEqual(Object.fromEntries(zelfde.ritten.map((r) => [r.klant, r.volgorde])), volg);
  fout(() => pasToe(staat, { op: 'ritVolgorde', ids: [] }, nu), 400);
  fout(() => pasToe(staat, { op: 'ritVolgorde', datum: '2026-12-32', ids: [] }, nu), 400);
});

test('ritKopie: terugbrengen plannen', () => {
  let staat = nieuweRit(LEEG, { soort: 'ophalen', datum: '2026-12-07', uur: '10:00', klant: 'Claes', adres: 'Laan 3', telefoon: '03 123', wat: '2 kostuums', notitie: 'achterdeur' });
  staat = nieuweRit(staat, { datum: '2026-12-09', klant: 'Al op die dag' });
  const bron = staat.ritten[0];
  staat = pasToe(staat, { op: 'ritKopie', id: bron.id, datum: '2026-12-09', soort: 'brengen' }, dagen(2));
  assert.equal(staat.ritten.length, 3);
  const k = staat.ritten[2];
  assert.notEqual(k.id, bron.id);
  assert.equal(k.soort, 'brengen');
  assert.equal(k.datum, '2026-12-09');
  assert.equal(k.klant, 'Claes');
  assert.equal(k.adres, 'Laan 3');
  assert.equal(k.telefoon, '03 123');
  assert.equal(k.wat, '2 kostuums');
  assert.equal(k.uur, '');
  assert.equal(k.notitie, 'achterdeur');
  assert.equal(k.volgorde, 1);
  assert.equal(k.klaarOp, '');
  assert.equal(k.gemaaktOp, dagen(2).toISOString());
  assert.deepEqual(staat.ritten[0], bron, 'bron blijft');
  // Zonder geldige soort: omgekeerde van de bron.
  const s2 = pasToe(staat, { op: 'ritKopie', id: bron.id, datum: '2026-12-10' }, nu);
  assert.equal(s2.ritten.at(-1).soort, 'brengen');
  const s3 = pasToe(staat, { op: 'ritKopie', id: k.id, datum: '2026-12-10', soort: 'raar' }, nu);
  assert.equal(s3.ritten.at(-1).soort, 'ophalen');
  fout(() => pasToe(staat, { op: 'ritKopie', id: 'x', datum: '2026-12-09' }, nu), 404);
  fout(() => pasToe(staat, { op: 'ritKopie', id: bron.id }, nu), 400);
});

test('onthouden: nieuw, bijwerken hoofdletterongevoelig, en adresWis', () => {
  let staat = nieuweRit(LEEG, { datum: '2026-12-07', klant: 'Bakkerij Smet', adres: 'Markt 1', telefoon: '03 111' }, { onthouden: true });
  assert.equal(staat.adressen.length, 1);
  const a = staat.adressen[0];
  assert.match(a.id, /^a/);
  assert.deepEqual({ ...a, id: undefined }, { id: undefined, klant: 'Bakkerij Smet', adres: 'Markt 1', telefoon: '03 111', gebruiktOp: nu.toISOString() });

  // Zelfde klant, andere schrijfwijze: bijwerken, zelfde id.
  staat = pasToe(staat, { op: 'ritNieuw', rit: { datum: '2026-12-08', klant: 'BAKKERIJ smet', adres: 'Markt 2', telefoon: '' }, onthouden: true }, dagen(1));
  assert.equal(staat.adressen.length, 1);
  assert.equal(staat.adressen[0].id, a.id);
  assert.equal(staat.adressen[0].klant, 'BAKKERIJ smet');
  assert.equal(staat.adressen[0].adres, 'Markt 2');
  assert.equal(staat.adressen[0].telefoon, '03 111', 'leeg telefoonnummer overschrijft niet');
  assert.equal(staat.adressen[0].gebruiktOp, dagen(1).toISOString());

  // Alleen bij onthouden === true.
  staat = nieuweRit(staat, { datum: '2026-12-08', klant: 'Iemand' }, { onthouden: 'false' });
  staat = nieuweRit(staat, { datum: '2026-12-08', klant: 'Iemand anders' });
  assert.equal(staat.adressen.length, 1);

  // Zonder klantnaam: rit gaat door, niets onthouden.
  staat = nieuweRit(staat, { datum: '2026-12-08', adres: 'Enkel adres 5' }, { onthouden: true });
  assert.equal(staat.adressen.length, 1);
  assert.equal(staat.ritten.at(-1).adres, 'Enkel adres 5');

  // ritWijzig met onthouden gebruikt de volledige (samengevoegde) rit.
  const rit = staat.ritten.find((r) => r.klant === 'Iemand');
  staat = pasToe(staat, { op: 'ritWijzig', id: rit.id, rit: { telefoon: '0499' }, onthouden: true }, dagen(2));
  const iemand = staat.adressen.find((x) => x.klant === 'Iemand');
  assert.deepEqual({ adres: iemand.adres, telefoon: iemand.telefoon, gebruiktOp: iemand.gebruiktOp }, { adres: '', telefoon: '0499', gebruiktOp: dagen(2).toISOString() });
  staat = pasToe(staat, { op: 'ritWijzig', id: rit.id, rit: { adres: 'Nieuw 9' }, onthouden: true }, dagen(3));
  assert.equal(staat.adressen.length, 2);
  assert.equal(staat.adressen.find((x) => x.klant === 'Iemand').adres, 'Nieuw 9');

  // adresWis
  staat = pasToe(staat, { op: 'adresWis', id: a.id }, nu);
  assert.deepEqual(staat.adressen.map((x) => x.klant), ['Iemand']);
  fout(() => pasToe(staat, { op: 'adresWis', id: a.id }, nu), 404, /niet gevonden/);
  assert.equal(staat.ritten.length, 5, 'ritten blijven bij adresWis');
});

test('adresboek vol (300): de langst ongebruikte klant maakt plaats', () => {
  const adressen = Array.from({ length: 300 }, (_, i) => ({ id: 'a' + i, klant: 'K' + i, adres: '', telefoon: '', gebruiktOp: new Date(Date.UTC(2026, 0, 1) + (i === 7 ? -1 : i) * 1000).toISOString() }));
  const staat = nieuweRit({ adressen }, { datum: '2026-12-07', klant: 'Nieuw' }, { onthouden: true });
  assert.equal(staat.adressen.length, 300);
  assert.ok(!staat.adressen.some((a) => a.id === 'a7'));
  assert.ok(staat.adressen.some((a) => a.klant === 'Nieuw'));
  // Bestaande klant bijwerken als vol: niemand verdwijnt.
  const s2 = nieuweRit({ adressen }, { datum: '2026-12-07', klant: 'k5', adres: 'X' }, { onthouden: true });
  assert.equal(s2.adressen.length, 300);
  assert.equal(s2.adressen.find((a) => a.id === 'a5').adres, 'X');
});

test('privacy: gedane ritten van meer dan 14 dagen geleden verdwijnen bij elke handeling', () => {
  // nu = 2026-12-05; grens = 2026-11-21.
  const r = (id, datum, klaarOp) => ({ id, soort: 'ophalen', datum, uur: '', klant: id, adres: '', telefoon: '', wat: '', notitie: '', volgorde: 0, gemaaktOp: '2026-11-01T08:00:00.000Z', klaarOp });
  const oud = {
    taken: [{ id: 't1', titel: 'Open', soort: 'Overige', dringend: false, tegen: '', wachtOp: '', notitie: '', gemaaktOp: '2026-12-01T08:00:00.000Z', klaarOp: '' }],
    ritten: [
      r('gedaan15', '2026-11-20', '2026-11-20T10:00:00.000Z'),
      r('gedaan14', '2026-11-21', '2026-11-21T10:00:00.000Z'),
      r('open15', '2026-11-20', ''),
      r('gedaanRecent', '2026-12-04', '2026-12-04T10:00:00.000Z'),
      r('gedaanToekomst', '2026-12-10', '2026-12-04T10:00:00.000Z'),
    ],
  };
  // Ook een taak-handeling ruimt ritten op.
  const staat = pasToe(oud, { op: 'nieuw', taak: { titel: 'Iets' } }, nu);
  assert.deepEqual(staat.ritten.map((x) => x.id), ['gedaan14', 'open15', 'gedaanRecent', 'gedaanToekomst']);
  // Een dag later valt ook gedaan14 weg.
  const later = pasToe(staat, { op: 'wisKlaar' }, dagen(1));
  assert.deepEqual(later.ritten.map((x) => x.id), ['open15', 'gedaanRecent', 'gedaanToekomst']);
  assert.equal(oud.ritten.length, 5, 'invoer niet gewijzigd');
});

test('privacy: dagrand volgens Brusselse tijd', () => {
  // 2026-12-05 23:30 in Brussel = 22:30 UTC; nog altijd 5 december.
  const laat = new Date('2026-12-05T22:30:00Z');
  const ritten = [{ id: 'x', datum: '2026-11-21', klaarOp: '2026-11-21T10:00:00.000Z' }];
  assert.equal(pasToe({ ritten }, { op: 'wisKlaar' }, laat).ritten.length, 1);
  // 2026-12-06 00:30 in Brussel = 23:30 UTC op 5 december; nu wel weg.
  const naMiddernacht = new Date('2026-12-05T23:30:00Z');
  assert.equal(pasToe({ ritten }, { op: 'wisKlaar' }, naMiddernacht).ritten.length, 0);
});

test('oude staat {taken} zonder ritten/adressen blijft werken; niets gaat verloren', () => {
  const taak = { id: 't1', titel: 'Factuur', soort: 'Facturen & betalingen', dringend: true, tegen: '2026-12-10', wachtOp: '', notitie: 'n', gemaaktOp: '2026-12-01T08:00:00.000Z', klaarOp: '' };
  const oud = { taken: [taak], ander: { blijft: 1 } };
  let staat = pasToe(oud, { op: 'klaar', id: 't1' }, nu);
  assert.deepEqual(staat.ritten, []);
  assert.deepEqual(staat.adressen, []);
  assert.deepEqual(staat.ander, { blijft: 1 }, 'onbekende sleutels blijven');
  assert.equal(staat.taken[0].titel, 'Factuur');
  staat = pasToe(oud, { op: 'ritNieuw', rit: { datum: '2026-12-07', klant: 'A' }, onthouden: true }, nu);
  assert.deepEqual(staat.taken, [taak]);
  assert.equal(staat.ritten.length, 1);
  assert.equal(staat.adressen.length, 1);
  assert.deepEqual(oud, { taken: [taak], ander: { blijft: 1 } }, 'oude staat niet gewijzigd');
  // Helemaal leeg of rare waarden.
  assert.equal(pasToe({}, { op: 'ritNieuw', rit: { datum: '2026-12-07', klant: 'A' } }, nu).ritten.length, 1);
  assert.equal(pasToe({ ritten: 'kapot', adressen: null }, { op: 'ritNieuw', rit: { datum: '2026-12-07', klant: 'A' } }, nu).ritten.length, 1);
});

test('taak-handelingen laten ritten en adressen staan', () => {
  let staat = nieuweRit(LEEG, { datum: '2026-12-07', klant: 'A' }, { onthouden: true });
  staat = pasToe(staat, { op: 'nieuw', taak: { titel: 'T' } }, nu);
  staat = pasToe(staat, { op: 'klaar', id: staat.taken[0].id }, nu);
  staat = pasToe(staat, { op: 'wisKlaar' }, nu);
  assert.equal(staat.ritten.length, 1);
  assert.equal(staat.adressen.length, 1);
  assert.deepEqual(staat.taken, []);
  assert.equal(SOORTEN.length, 6);
});

test('LEEG wordt nooit gewijzigd', () => {
  let staat = nieuweRit(LEEG, { datum: '2026-12-07', klant: 'A' }, { onthouden: true });
  pasToe(LEEG, { op: 'nieuw', taak: { titel: 'x' } }, nu);
  pasToe(LEEG, { op: 'ritVolgorde', datum: '2026-12-07', ids: [] }, nu);
  pasToe(staat, { op: 'adresWis', id: staat.adressen[0].id }, nu);
  assert.deepEqual(LEEG, { taken: [], ritten: [], adressen: [] });
});

test('onbekende handeling', () => {
  fout(() => pasToe(LEEG, { op: 'ritVliegen' }, nu), 400, /Onbekende/);
  fout(() => pasToe(LEEG, null, nu), 400);
});

test('ritten met een uur komen op uur tussen de andere ritten', () => {
  const D = '2026-12-07';
  let s = nieuweRit(LEEG, { datum: D, klant: 'Tien', uur: '10:00' });
  s = nieuweRit(s, { datum: D, klant: 'Zonder' });
  s = nieuweRit(s, { datum: D, klant: 'Negen', uur: '09:00' });
  s = nieuweRit(s, { datum: D, klant: 'Elf', uur: '11:00' });
  const volg = (st) => st.ritten.filter((r) => r.datum === D).sort((a, b) => a.volgorde - b.volgorde).map((r) => r.klant);
  assert.deepEqual(volg(s), ['Negen', 'Tien', 'Elf', 'Zonder']);
  // Uur wijzigen verplaatst de rit.
  const tien = s.ritten.find((r) => r.klant === 'Tien');
  s = pasToe(s, { op: 'ritWijzig', id: tien.id, rit: { uur: '12:00' } }, nu);
  assert.deepEqual(volg(s), ['Negen', 'Elf', 'Tien', 'Zonder']);
  // Volgnummers zijn 0..n zonder gaten.
  assert.deepEqual(s.ritten.map((r) => r.volgorde).sort(), [0, 1, 2, 3]);
  // Iets anders wijzigen laat de handmatige volgorde staan.
  const ids = s.ritten.map((r) => r.id).reverse();
  s = pasToe(s, { op: 'ritVolgorde', datum: D, ids }, nu);
  const voor = volg(s);
  s = pasToe(s, { op: 'ritWijzig', id: tien.id, rit: { wat: 'kostuum' } }, nu);
  assert.deepEqual(volg(s), voor);
});

test('ritKopie neemt de notitie mee', () => {
  let s = nieuweRit(LEEG, { datum: '2026-12-07', klant: 'A', notitie: 'bel aan bij buren' });
  s = pasToe(s, { op: 'ritKopie', id: s.ritten[0].id, datum: '2026-12-09', soort: 'brengen' }, nu);
  assert.equal(s.ritten[1].notitie, 'bel aan bij buren');
});
