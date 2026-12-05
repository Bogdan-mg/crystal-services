// De regels van het werkbord: taken, ritten (ophalen/brengen) en het adresboek.
// Draait op de server op de meest recente versie, zodat twee toestellen elkaars werk niet overschrijven.

export const SOORTEN = ['Klanten & ophalingen', 'Facturen & betalingen', 'Leveranciers & aankopen', 'Administratie', 'Winkel & onderhoud', 'Overige'];
export const RIT_SOORTEN = ['ophalen', 'brengen'];
export const LEEG = { taken: [], ritten: [], adressen: [] };
const MAX_TAKEN = 500;
const BEWAAR_KLAAR_DAGEN = 30;
const MAX_RITTEN = 500;
const MAX_ADRESSEN = 300;
// Privacy: gedane ritten verdwijnen als hun datum meer dan 14 dagen voorbij is.
const BEWAAR_RIT_DAGEN = 14;
const DAG_MS = 86400000;

export class Fout extends Error {
  constructor(boodschap, status = 400) {
    super(boodschap);
    this.status = status;
  }
}

const tekst = (v, max) => String(v ?? '').trim().slice(0, max);
const isDag = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

function velden(invoer, oud = {}) {
  const uit = { ...oud };
  if ('titel' in invoer) uit.titel = tekst(invoer.titel, 200);
  if ('soort' in invoer) uit.soort = SOORTEN.includes(invoer.soort) ? invoer.soort : 'Overige';
  if ('dringend' in invoer) uit.dringend = Boolean(invoer.dringend);
  if ('tegen' in invoer) uit.tegen = isDag(invoer.tegen) ? invoer.tegen : '';
  if ('wachtOp' in invoer) uit.wachtOp = tekst(invoer.wachtOp, 80);
  if ('notitie' in invoer) uit.notitie = tekst(invoer.notitie, 500);
  return uit;
}

// Een echte kalenderdag (geen 2026-13-45).
function isEchteDag(v) {
  if (!isDag(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
const isUur = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || ''));
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Vandaag in België als 'YYYY-MM-DD'.
const dagInBrussel = (nu) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' }).format(nu);
const dagMin = (dag, n) => new Date(Date.parse(dag + 'T00:00:00Z') - n * DAG_MS).toISOString().slice(0, 10);

// Rit-velden via een vaste lijst: id, volgorde, gemaaktOp en klaarOp kunnen zo niet van buitenaf gezet worden.
function ritVelden(invoer, oud = {}) {
  const uit = { ...oud };
  if ('soort' in invoer) uit.soort = RIT_SOORTEN.includes(invoer.soort) ? invoer.soort : 'ophalen';
  if ('datum' in invoer) uit.datum = isEchteDag(invoer.datum) ? invoer.datum : '';
  if ('uur' in invoer) uit.uur = isUur(invoer.uur) ? invoer.uur : '';
  if ('klant' in invoer) uit.klant = tekst(invoer.klant, 80);
  if ('adres' in invoer) uit.adres = tekst(invoer.adres, 160);
  if ('telefoon' in invoer) uit.telefoon = tekst(invoer.telefoon, 30);
  if ('wat' in invoer) uit.wat = tekst(invoer.wat, 300);
  if ('notitie' in invoer) uit.notitie = tekst(invoer.notitie, 300);
  return uit;
}

function controleerRit(r) {
  if (!r.datum) throw new Fout('Kies een dag voor de rit');
  if (!r.klant && !r.adres) throw new Fout('Vul een klant of een adres in');
}

// Een id dat nog niet in de lijst voorkomt.
function nieuwId(letter, lijst, nu) {
  for (;;) {
    const id = letter + nu.getTime().toString(36) + Math.random().toString(36).slice(2, 6);
    if (!lijst.some((x) => x.id === id)) return id;
  }
}

// Volgende volgnummer voor een dag (achteraan).
function einde(ritten, datum, behalve) {
  const nrs = ritten.filter((r) => r.datum === datum && r.id !== behalve).map((r) => (Number.isFinite(r.volgorde) ? r.volgorde : -1));
  return nrs.length ? Math.max(...nrs) + 1 : 0;
}

// Zet een rit met een uur op zijn plaats tussen de andere ritten van die dag en nummert de dag 0..n.
// Vóór de eerste rit met een later uur; zijn er geen latere, dan na de laatste rit met een uur.
// Ritten zonder uur blijven achteraan (een rit zonder uur gaat zelf achteraan).
function plaats(ritten, rit) {
  const anderen = ritten.filter((r) => r.datum === rit.datum && r.id !== rit.id)
    .sort((a, b) => (a.volgorde ?? 0) - (b.volgorde ?? 0));
  let i = anderen.length;
  if (rit.uur) {
    const later = anderen.findIndex((r) => r.uur && r.uur > rit.uur);
    if (later >= 0) i = later;
    else {
      let laatste = -1;
      anderen.forEach((r, j) => { if (r.uur) laatste = j; });
      i = laatste + 1;
    }
  }
  anderen.splice(i, 0, rit);
  const nr = new Map(anderen.map((r, n) => [r.id, n]));
  return ritten.map((r) => (nr.has(r.id) && r.datum === rit.datum ? { ...r, volgorde: nr.get(r.id) } : r));
}

// Klant in het adresboek bewaren of bijwerken (uniek op naam, hoofdletterongevoelig).
// Lege velden van de rit overschrijven geen bewaarde gegevens.
function onthoud(staat, rit, iso, nu) {
  if (!rit.klant) return;
  const sleutel = rit.klant.toLowerCase();
  const i = staat.adressen.findIndex((a) => String(a.klant || '').toLowerCase() === sleutel);
  if (i >= 0) {
    const a = staat.adressen[i];
    staat.adressen[i] = { ...a, klant: rit.klant, adres: rit.adres || a.adres || '', telefoon: rit.telefoon || a.telefoon || '', gebruiktOp: iso };
    return;
  }
  // Vol: de klant die het langst niet gebruikt werd, maakt plaats.
  while (staat.adressen.length >= MAX_ADRESSEN) {
    let oudste = 0;
    staat.adressen.forEach((a, j) => { if (String(a.gebruiktOp || '') < String(staat.adressen[oudste].gebruiktOp || '')) oudste = j; });
    staat.adressen.splice(oudste, 1);
  }
  staat.adressen.push({ id: nieuwId('a', staat.adressen, nu), klant: rit.klant, adres: rit.adres || '', telefoon: rit.telefoon || '', gebruiktOp: iso });
}

/** Past één handeling toe en geeft de nieuwe staat terug. */
export function pasToe(oud, actie, nu = new Date()) {
  const iso = nu.toISOString();
  // Afgevinkte taken blijven 30 dagen staan en verdwijnen daarna vanzelf.
  const grens = new Date(nu.getTime() - BEWAAR_KLAAR_DAGEN * 86400000).toISOString();
  // Gedane ritten met een datum van meer dan 14 dagen geleden worden gewist (niet-gedane blijven).
  const ritGrens = dagMin(dagInBrussel(nu), BEWAAR_RIT_DAGEN);
  const staat = {
    ...oud,
    taken: (oud.taken || []).filter((t) => !t.klaarOp || t.klaarOp >= grens),
    ritten: (Array.isArray(oud.ritten) ? oud.ritten : []).filter((r) => !r.klaarOp || !(r.datum < ritGrens)),
    adressen: Array.isArray(oud.adressen) ? [...oud.adressen] : [],
  };
  const zoekRit = (id) => {
    const i = staat.ritten.findIndex((r) => r.id === id);
    if (i < 0) throw new Fout('Rit niet gevonden', 404);
    return i;
  };
  const ritInvoer = isObject(actie?.rit) ? actie.rit : {};
  const zoek = (id) => {
    const i = staat.taken.findIndex((t) => t.id === id);
    if (i < 0) throw new Fout('Taak niet gevonden', 404);
    return i;
  };
  switch (actie?.op) {
    case 'nieuw': {
      const t = velden({ titel: '', soort: 'Overige', dringend: false, tegen: '', wachtOp: '', notitie: '', ...(actie.taak || {}) });
      if (!t.titel) throw new Fout('Typ eerst wat er moet gebeuren');
      if (staat.taken.length >= MAX_TAKEN) throw new Fout('Het werkbord is vol: wis eerst afgevinkte taken');
      staat.taken.push({ id: 't' + nu.getTime().toString(36) + Math.random().toString(36).slice(2, 6), ...t, gemaaktOp: iso, klaarOp: '' });
      return staat;
    }
    case 'wijzig': {
      const i = zoek(actie.id);
      const t = velden(actie.taak || {}, staat.taken[i]);
      if (!t.titel) throw new Fout('Typ eerst wat er moet gebeuren');
      staat.taken[i] = t;
      return staat;
    }
    case 'klaar': {
      const i = zoek(actie.id);
      staat.taken[i] = { ...staat.taken[i], klaarOp: actie.klaar === false ? '' : iso };
      return staat;
    }
    case 'wis': {
      staat.taken.splice(zoek(actie.id), 1);
      return staat;
    }
    case 'wisKlaar': {
      staat.taken = staat.taken.filter((t) => !t.klaarOp);
      return staat;
    }
    case 'ritNieuw': {
      const r = ritVelden({ soort: 'ophalen', datum: '', uur: '', klant: '', adres: '', telefoon: '', wat: '', notitie: '', ...ritInvoer });
      controleerRit(r);
      if (staat.ritten.length >= MAX_RITTEN) throw new Fout('Te veel ritten: wis eerst oude ritten');
      const rit = { id: nieuwId('r', staat.ritten, nu), ...r, volgorde: einde(staat.ritten, r.datum), gemaaktOp: iso, klaarOp: '' };
      staat.ritten = plaats([...staat.ritten, rit], rit);
      if (actie.onthouden === true) onthoud(staat, rit, iso, nu);
      return staat;
    }
    case 'ritWijzig': {
      const i = zoekRit(actie.id);
      if ('datum' in ritInvoer && !isEchteDag(ritInvoer.datum)) throw new Fout('Kies een geldige dag voor de rit');
      const oudRit = staat.ritten[i];
      const r = ritVelden(ritInvoer, oudRit);
      controleerRit(r);
      staat.ritten[i] = r;
      // Andere dag of ander uur: opnieuw op uur plaatsen.
      if (r.datum !== oudRit.datum || r.uur !== oudRit.uur) staat.ritten = plaats(staat.ritten, r);
      if (actie.onthouden === true) onthoud(staat, r, iso, nu);
      return staat;
    }
    case 'ritKlaar': {
      const i = zoekRit(actie.id);
      staat.ritten[i] = { ...staat.ritten[i], klaarOp: actie.klaar === false ? '' : iso };
      return staat;
    }
    case 'ritWis': {
      staat.ritten.splice(zoekRit(actie.id), 1);
      return staat;
    }
    case 'ritVolgorde': {
      if (!isEchteDag(actie.datum)) throw new Fout('Kies een geldige dag');
      const ids = Array.isArray(actie.ids) ? actie.ids : [];
      const vanDag = staat.ritten.filter((r) => r.datum === actie.datum);
      const genoemd = [];
      for (const id of ids) {
        const r = vanDag.find((x) => x.id === id);
        if (r && !genoemd.includes(r)) genoemd.push(r);
      }
      // Niet-genoemde ritten van die dag sluiten achteraan aan, in hun oude volgorde.
      const rest = vanDag.filter((r) => !genoemd.includes(r)).sort((a, b) => (a.volgorde ?? 0) - (b.volgorde ?? 0));
      const nieuweVolgorde = new Map([...genoemd, ...rest].map((r, n) => [r.id, n]));
      staat.ritten = staat.ritten.map((r) => (nieuweVolgorde.has(r.id) && r.datum === actie.datum ? { ...r, volgorde: nieuweVolgorde.get(r.id) } : r));
      return staat;
    }
    case 'ritKopie': {
      const bron = staat.ritten[zoekRit(actie.id)];
      if (!isEchteDag(actie.datum)) throw new Fout('Kies een dag voor de rit');
      if (staat.ritten.length >= MAX_RITTEN) throw new Fout('Te veel ritten: wis eerst oude ritten');
      // Zonder geldige soort: het omgekeerde van de bron (ophalen → brengen).
      const soort = RIT_SOORTEN.includes(actie.soort) ? actie.soort : bron.soort === 'brengen' ? 'ophalen' : 'brengen';
      staat.ritten.push({
        id: nieuwId('r', staat.ritten, nu), soort, datum: actie.datum, uur: '',
        klant: bron.klant || '', adres: bron.adres || '', telefoon: bron.telefoon || '', wat: bron.wat || '', notitie: bron.notitie || '',
        volgorde: einde(staat.ritten, actie.datum), gemaaktOp: iso, klaarOp: '',
      });
      return staat;
    }
    case 'adresWis': {
      const i = staat.adressen.findIndex((a) => a.id === actie.id);
      if (i < 0) throw new Fout('Klant niet gevonden', 404);
      staat.adressen.splice(i, 1);
      return staat;
    }
    default:
      throw new Fout('Onbekende handeling');
  }
}
