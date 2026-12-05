// Crystal Werkbord: taken en ritten (ophalen en terugbrengen) van de zaak.
// Gewone HTML, CSS en JavaScript, geen build nodig.
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WINKEL = 'Lodewijk van Berckenlaan 189, 2140 Borgerhout';
  const STOPS_PER_DEEL = 4; // Google Maps in gsm-browser: bestemming + max. 3 tussenstops
  let pin = '';
  try { pin = localStorage.getItem('werkbord-pin') || ''; } catch {}
  let staat = { taken: [], soorten: [], ritten: [], adressen: [] };
  let filter = '';
  let tab = 'vandaag';
  let gekozenDag = '';   // Ritten: getoonde dag
  let week = 0;          // Ritten: hoeveel weken verder dan vandaag

  // ---------- Datums (altijd lokale tijd, dag eerst) ----------
  const isoVan = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const vandaagIso = () => isoVan(new Date());
  const datumVan = (iso) => { const [j, m, d] = iso.split('-').map(Number); return new Date(j, m - 1, d, 12); };
  const dagPlus = (iso, n) => { const d = datumVan(iso); return isoVan(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12)); };
  const verschil = (a, b) => Math.round((datumVan(b) - datumVan(a)) / 86400000);
  const opmaak = (iso, o) => datumVan(iso).toLocaleDateString('nl-BE', o).replace(/\./g, '');
  const mooiDag = (iso) => opmaak(iso, { weekday: 'short', day: 'numeric', month: 'short' });   // "di 8 dec"
  const kortDag = (iso) => opmaak(iso, { weekday: 'short', day: 'numeric' });                  // "di 8"
  const langDag = (iso) => opmaak(iso, { weekday: 'long', day: 'numeric', month: 'long' });     // "dinsdag 8 december"
  // Zoeken zonder hoofdletters, accenten, spaties, leestekens of streepjes (ook voor telefoonnummers).
  const norm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const isDag = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  function dagNaam(iso) {
    const v = vandaagIso();
    if (iso === v) return 'Vandaag';
    if (iso === dagPlus(v, 1)) return 'Morgen';
    if (iso === dagPlus(v, -1)) return 'Gisteren';
    return '';
  }

  // ---------- Server ----------
  async function api(methode, body) {
    const res = await fetch('/api/taken', { method: methode, headers: { 'Content-Type': 'application/json', 'x-pin': pin }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { vergrendel(data.error || 'Verkeerde pincode'); throw new Error('pin'); }
    if (!res.ok) throw new Error(data.error || 'Er ging iets mis');
    return data;
  }
  function vergrendel(fout) {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    $('#app').hidden = true; $('#slot').hidden = false; $('#slot-fout').textContent = fout || '';
    $('#slot-pin').value = ''; $('#slot-pin').focus();
  }
  async function laad() {
    staat = await api('GET');
    $('#slot').hidden = true; $('#app').hidden = false;
    toon();
  }
  async function doe(actie) { staat = await api('POST', actie); toon(); }
  // Voor knoppen buiten een formulier: fout tonen als melding onderaan.
  async function probeer(actie, gelukt) {
    try { await doe(actie); if (gelukt) toast(gelukt); return true; }
    catch (err) { if (err.message !== 'pin') { toast(err.message, true); toon(); } return false; }
  }
  $('#slot-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    pin = $('#slot-pin').value.trim();
    try { await laad(); try { localStorage.setItem('werkbord-pin', pin); } catch {} }
    catch (err) { if (err.message !== 'pin') $('#slot-fout').textContent = err.message; }
  });

  let toastKlok;
  function toast(t, fout) {
    const el = $('#toast'); el.textContent = t; el.classList.toggle('fout-toast', Boolean(fout)); el.hidden = false;
    clearTimeout(toastKlok); toastKlok = setTimeout(() => { el.hidden = true; }, fout ? 4500 : 2500);
  }

  // ---------- Taken ----------
  const open = (t) => !t.klaarOp;
  const wacht = (t) => open(t) && Boolean(t.wachtOp);
  const zelf = (t) => open(t) && !t.wachtOp;
  const vandaagOfLaat = (t, v) => open(t) && t.tegen && t.tegen <= v;
  // Volgorde: dringend eerst, dan op datum (zonder datum achteraan), dan de oudste.
  const volgorde = (a, b) => Number(b.dringend) - Number(a.dringend) || (a.tegen || '9999').localeCompare(b.tegen || '9999') || String(a.gemaaktOp).localeCompare(String(b.gemaaktOp));

  function rij(t, metSoort) {
    const v = vandaagIso();
    const labels = [];
    if (open(t) && t.dringend) labels.push('<span class="label rood">Dringend</span>');
    if (open(t) && t.tegen) labels.push(`<span class="label ${t.tegen < v ? 'rood' : t.tegen === v ? 'oranje' : ''}">${t.tegen < v ? 'Te laat · ' : ''}${t.tegen === v ? 'Vandaag' : esc(mooiDag(t.tegen))}</span>`);
    if (open(t) && t.wachtOp) labels.push(`<span class="label blauw">Wacht op ${esc(t.wachtOp)}</span>`);
    if (metSoort) labels.push(`<span class="label">${esc(t.soort)}</span>`);
    if (t.klaarOp) labels.push(`<span class="label">Afgevinkt ${esc(mooiDag(t.klaarOp.slice(0, 10)))}</span>`);
    return `<li class="taak${t.klaarOp ? ' klaar' : ''}${open(t) && t.dringend ? ' dringend' : ''}">
      <label class="vinkje"><input type="checkbox" data-klaar="${esc(t.id)}"${t.klaarOp ? ' checked' : ''} aria-label="Afvinken"></label>
      <button type="button" class="inhoud" data-open="${esc(t.id)}">
        <span class="naam">${esc(t.titel)}</span>
        ${labels.length ? `<span class="meta">${labels.join('')}</span>` : ''}
        ${t.notitie ? `<span class="noot">${esc(t.notitie)}</span>` : ''}
      </button></li>`;
  }

  function toonTaken() {
    const v = vandaagIso();
    const taken = staat.taken || [];
    const week7 = new Date(Date.now() - 7 * 86400000).toISOString();
    const tellers = [
      ['dringend', 'rood', taken.filter((t) => open(t) && t.dringend).length, 'Dringend'],
      ['vandaag', 'oranje', taken.filter((t) => vandaagOfLaat(t, v)).length, 'Vandaag of te laat'],
      ['open', '', taken.filter(open).length, 'Open taken'],
      ['wacht', '', taken.filter(wacht).length, 'Wacht op iemand anders'],
      ['klaar', 'groen', taken.filter((t) => t.klaarOp && t.klaarOp >= week7).length, 'Afgevinkt (7 dagen)'],
    ];
    $('#tegels').innerHTML = tellers.map(([id, kleur, n, naam]) => `<button type="button" class="tegel ${kleur}" data-filter="${id}" aria-pressed="${filter === id}"><b>${n}</b><span>${naam}</span></button>`).join('');
    $('#vandaag').textContent = mooiDag(v);

    // Eerst doen: wat dringend is, vandaag moet of te laat is, en niet op iemand anders wacht.
    const eerst = taken.filter((t) => zelf(t) && (t.dringend || vandaagOfLaat(t, v))).sort(volgorde);
    $('#eerst-lijst').innerHTML = eerst.length ? `<ul class="taken">${eerst.map((t) => rij(t, true)).join('')}</ul>`
      : !taken.length ? '<p class="leeg">Nog geen taken. Tik op + Nieuwe taak om er een toe te voegen.</p>'
      : `<p class="leeg">${taken.some(open) ? 'Niets dringends. Alles is afgevinkt, heeft nog tijd of wacht op iemand anders.' : 'Niets dringends. Alles is afgevinkt.'}</p>`;

    const wachtend = taken.filter(wacht).sort(volgorde);
    $('#wacht-blok').hidden = !wachtend.length;
    $('#wacht-lijst').innerHTML = wachtend.map((t) => rij(t, true)).join('');

    const past = (t) => filter === 'dringend' ? open(t) && t.dringend : filter === 'vandaag' ? vandaagOfLaat(t, v) : filter === 'wacht' ? wacht(t) : true;
    $('#soorten').innerHTML = (staat.soorten || []).map((soort) => {
      const hier = taken.filter((t) => t.soort === soort);
      const op = hier.filter(open).filter(past).sort(volgorde);
      const klaar = hier.filter((t) => t.klaarOp).sort((a, b) => b.klaarOp.localeCompare(a.klaarOp));
      const toonKlaar = filter === 'klaar';
      return `<section class="soort"><div class="soort-kop"><h3>${esc(soort)}</h3><span>${hier.filter(open).length} open</span></div>
        ${toonKlaar ? '' : op.length ? `<ul class="taken">${op.map((t) => rij(t)).join('')}</ul>` : `<p class="leeg">${filter && hier.some(open) ? 'Niets voor deze keuze.' : 'Niets open.'}</p>`}
        ${klaar.length ? `<details${toonKlaar ? ' open' : ''}><summary>${klaar.length} afgevinkt</summary><ul class="taken">${klaar.map((t) => rij(t)).join('')}</ul></details>` : toonKlaar ? '<p class="leeg">Niets afgevinkt.</p>' : ''}</section>`;
    }).join('');
  }

  // ---------- Ritten ----------
  const LEEG_RITTEN = 'Nog geen ritten. Tik op + Nieuwe rit om een ophaling of levering te plannen.';
  const ritten = () => staat.ritten || [];
  const adressen = () => staat.adressen || [];
  const ritOpen = (r) => !r.klaarOp;
  // Volgorde binnen een dag: handmatige volgorde, dan uur (zonder uur achteraan), dan de oudste.
  const ritVolgorde = (a, b) => (Number(a.volgorde) || 0) - (Number(b.volgorde) || 0) || (a.uur || '99:99').localeCompare(b.uur || '99:99') || String(a.gemaaktOp).localeCompare(String(b.gemaaktOp));
  const ritVanDag = (iso) => ritten().filter((r) => r.datum === iso).sort(ritVolgorde);
  const achterstallig = () => ritten().filter((r) => ritOpen(r) && r.datum < vandaagIso()).sort((a, b) => a.datum.localeCompare(b.datum) || ritVolgorde(a, b));
  const telLink = (tel) => 'tel:' + String(tel || '').replace(/[^\d+]/g, '');
  const kaartLink = (adres) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(adres);
  // Navigeren vanaf waar je nu bent (geen vertrekpunt = huidige locatie).
  const navigeer = (adres) => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(adres) + '&travelmode=driving';
  const routeNaar = (adres) => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(WINKEL)}&destination=${encodeURIComponent(adres)}&travelmode=driving`;
  const soortLabel = (s) => s === 'brengen' ? '📦 Brengen' : '🧺 Ophalen';

  // Route over alle niet-gedane ritten met adres van die dag, in volgorde, vertrek aan de winkel.
  // Google Maps neemt in een gsm-browser maar 3 tussenstops: bij meer stops splitsen we de route
  // in delen van max. 4 stops; elk volgend deel vertrekt aan de laatste stop van het vorige.
  function route(iso) {
    const stops = ritVanDag(iso).filter((r) => ritOpen(r) && r.adres).map((r) => r.adres);
    const delen = [];
    for (let i = 0; i < stops.length; i += STOPS_PER_DEEL) {
      const mee = stops.slice(i, i + STOPS_PER_DEEL);
      const van = i === 0 ? WINKEL : stops[i - 1];
      let url = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(van)}&destination=${encodeURIComponent(mee[mee.length - 1])}&travelmode=driving`;
      if (mee.length > 1) url += '&waypoints=' + mee.slice(0, -1).map(encodeURIComponent).join('%7C');
      delen.push({ url, van: i + 1, tot: i + mee.length });
    }
    return { delen, aantal: stops.length };
  }
  function zetRoute(el, iso, uitlegEl, delenEl) {
    const r = route(iso);
    const eerste = r.delen[0];
    if (eerste) { el.href = eerste.url; el.removeAttribute('aria-disabled'); el.classList.remove('uit'); }
    else { el.removeAttribute('href'); el.setAttribute('aria-disabled', 'true'); el.classList.add('uit'); }
    el.dataset.tekst = el.dataset.tekst || el.textContent;
    el.textContent = r.delen.length > 1 ? 'Deel 1: stop 1–4' : el.dataset.tekst;
    delenEl.innerHTML = r.delen.slice(1).map((d, i) => `<a class="knop klein" href="${esc(d.url)}" target="_blank" rel="noopener">Deel ${i + 2}: stop ${d.van === d.tot ? d.van : `${d.van}–${d.tot}`}</a>`).join('');
    delenEl.hidden = r.delen.length < 2;
    if (uitlegEl) {
      uitlegEl.textContent = !r.aantal ? 'Nog geen ritten met adres om te rijden.'
        : `${r.aantal} ${r.aantal === 1 ? 'stop' : 'stops'} in deze volgorde, vertrek aan de winkel.` + (r.delen.length > 1 ? ` Google Maps neemt maar ${STOPS_PER_DEEL} stops per keer: open na deel 1 het volgende deel.` : '');
    }
  }

  // Eén rit-kaart. opties: { pijlen: lijst ids voor ↑↓ of null, datum: datum tonen }
  function ritKaart(r, opties = {}) {
    const klaar = !ritOpen(r);
    const ids = opties.pijlen;
    const i = ids ? ids.indexOf(r.id) : -1;
    const kop = [];
    if (opties.datum) kop.push(`<span class="label rood">${esc(mooiDag(r.datum))}</span>`);
    kop.push(`<span class="label soort-${r.soort === 'brengen' ? 'brengen' : 'ophalen'}">${soortLabel(r.soort)}</span>`);
    if (klaar) kop.push('<span class="label groen">Gedaan</span>');
    const naam = r.klant || r.adres || 'Zonder naam';
    return `<article class="rit${klaar ? ' klaar' : ''} ${r.soort === 'brengen' ? 'brengen' : 'ophalen'}">
      <div class="rit-kop">${r.uur ? `<span class="uur">± ${esc(r.uur)}</span>` : '<span class="uur leeg-uur">geen uur</span>'}${kop.join('')}</div>
      <h3 class="klant">${esc(naam)}</h3>
      ${r.adres && r.klant ? `<a class="adres" href="${esc(navigeer(r.adres))}" target="_blank" rel="noopener">📍 ${esc(r.adres)}</a>` : r.adres ? `<a class="adres" href="${esc(navigeer(r.adres))}" target="_blank" rel="noopener">📍 Route naar hier</a>` : ''}
      ${r.wat ? `<p class="wat">${esc(r.wat)}</p>` : ''}
      ${r.notitie ? `<p class="noot">${esc(r.notitie)}</p>` : ''}
      <div class="rit-knoppen">
        ${r.telefoon ? `<a class="knop klein" href="${esc(telLink(r.telefoon))}">📞 Bel</a>` : '<span class="knop klein uit" aria-hidden="true">📞 —</span>'}
        ${klaar ? `<button type="button" class="knop klein" data-rit-terug="${esc(r.id)}">↺ Terugzetten</button>`
          : `<button type="button" class="knop klein gedaan" data-rit-klaar="${esc(r.id)}">✓ Gedaan</button>`}
        <button type="button" class="knop klein ikoon" data-rit-open="${esc(r.id)}" aria-label="Aanpassen">✎</button>
        ${ids ? `<button type="button" class="knop klein ikoon" data-rit-op="${esc(r.id)}" aria-label="Eerder"${i <= 0 ? ' disabled' : ''}>↑</button>
        <button type="button" class="knop klein ikoon" data-rit-neer="${esc(r.id)}" aria-label="Later"${i < 0 || i >= ids.length - 1 ? ' disabled' : ''}>↓</button>` : ''}
      </div>
    </article>`;
  }

  // Lijst van één dag: open ritten in volgorde (met ↑↓), gedane onderaan.
  function dagLijst(iso, leegTekst) {
    const alle = ritVanDag(iso);
    const op = alle.filter(ritOpen);
    const klaar = alle.filter((r) => !ritOpen(r));
    const ids = op.map((r) => r.id);
    let html = op.length ? `<div class="ritten">${op.map((r) => ritKaart(r, { pijlen: ids })).join('')}</div>` : `<p class="leeg">${esc(leegTekst)}</p>`;
    if (klaar.length) html += `<details class="gedaan-blok"><summary>${klaar.length} gedaan</summary><div class="ritten">${klaar.map((r) => ritKaart(r)).join('')}</div></details>`;
    return html;
  }

  // "4 open · 1 gedaan" (alleen open ritten tellen overal mee)
  function telTekst(iso) {
    const alle = ritVanDag(iso);
    const op = alle.filter(ritOpen).length;
    const klaar = alle.length - op;
    return `· ${op} open` + (klaar ? ` · ${klaar} gedaan` : '');
  }

  function achterBlok() {
    const lijst = achterstallig();
    if (!lijst.length) return '';
    return `<section class="achter"><h2 class="titel rood-titel">Achterstallig <span class="dagtel">· ${lijst.length} open</span></h2>
      <div class="ritten">${lijst.map((r) => ritKaart(r, { datum: true })).join('')}</div></section>`;
  }

  function toonVandaag() {
    const v = vandaagIso();
    const taken = staat.taken || [];
    const vandaagR = ritVanDag(v);
    const openR = vandaagR.filter(ritOpen);
    const tel = [
      ['ritten', '', openR.length, 'Open ritten'],
      ['ritten', '', openR.filter((r) => r.soort !== 'brengen').length, 'Ophalen'],
      ['ritten', '', openR.filter((r) => r.soort === 'brengen').length, 'Brengen'],
      ['taken', '', taken.filter(open).length, 'Open taken'],
      ['dringend', 'rood', taken.filter((t) => open(t) && t.dringend).length, 'Dringend'],
    ];
    $('#v-datum').textContent = langDag(v);
    $('#v-tegels').innerHTML = tel.map(([doel, kleur, n, naam]) => `<button type="button" class="tegel ${kleur}" data-ga="${doel}"><b>${n}</b><span>${esc(naam)}</span></button>`).join('');
    zetRoute($('#v-route'), v, $('#v-route-uitleg'), $('#v-route-delen'));

    const achter = achterstallig();
    $('#v-achter').innerHTML = achter.length ? `<button type="button" class="melding-kaart" data-ga="achter"><b>${achter.length} ${achter.length === 1 ? 'rit' : 'ritten'} van vorige dagen niet gedaan</b><span>Bekijk achterstallig ›</span></button>` : '';
    $('#v-ritten').innerHTML = dagLijst(v, ritten().length ? 'Geen ritten vandaag.' : LEEG_RITTEN);
    $('#v-ritten-tel').textContent = telTekst(v);
    const m = dagPlus(v, 1);
    const nm = ritten().filter((r) => r.datum === m && ritOpen(r)).length;
    $('#v-morgen').innerHTML = `<button type="button" class="volgende-dag" data-ga="morgen"><span>Morgen, ${esc(mooiDag(m))}: <b>${nm ? `${nm} ${nm === 1 ? 'rit' : 'ritten'}` : 'geen ritten'}</b></span><span aria-hidden="true">›</span></button>`;

    const eerst = taken.filter((t) => zelf(t) && (t.dringend || vandaagOfLaat(t, v))).sort(volgorde);
    $('#v-taken').innerHTML = eerst.length ? `<ul class="taken">${eerst.map((t) => rij(t, true)).join('')}</ul>` : `<p class="leeg">${taken.length ? 'Niets dringends voor vandaag.' : 'Nog geen taken.'}</p>`;
  }

  function toonRitten() {
    const v = vandaagIso();
    if (!gekozenDag) gekozenDag = v;
    const begin = dagPlus(v, week * 7);
    const dagen = Array.from({ length: 7 }, (_, i) => dagPlus(begin, i));
    $('#week-naam').textContent = week === 0 ? 'Komende 7 dagen' : `${mooiDag(dagen[0])} – ${mooiDag(dagen[6])}`;
    $('#week-terug').disabled = false;
    const aantal = (iso) => ritten().filter((r) => r.datum === iso && ritOpen(r)).length;
    const buiten = !dagen.includes(gekozenDag);
    $('#r-dagen').innerHTML = dagen.map((iso) => {
      const n = aantal(iso);
      return `<button type="button" class="dag" data-dag="${iso}" aria-pressed="${iso === gekozenDag}"><span>${esc(dagNaam(iso) || kortDag(iso))}</span>${n ? `<small>${n} open</small>` : '<small class="nul">—</small>'}</button>`;
    }).join('') + `<button type="button" class="dag" data-dag-ander aria-pressed="${buiten}"><span>${buiten ? esc(kortDag(gekozenDag)) : 'Andere'}</span><small>${buiten ? 'andere dag' : 'kies dag'}</small></button>`;
    $('#r-achter').innerHTML = achterBlok();
    const naam = dagNaam(gekozenDag);
    $('#r-datum').innerHTML = `${naam ? esc(naam) + ', ' : ''}${esc(naam ? mooiDag(gekozenDag) : langDag(gekozenDag))} <span class="dagtel">${esc(telTekst(gekozenDag))}</span>`;
    zetRoute($('#r-route'), gekozenDag, $('#r-route-uitleg'), $('#r-route-delen'));
    $('#r-lijst').innerHTML = dagLijst(gekozenDag, ritten().length ? 'Geen ritten op deze dag.' : LEEG_RITTEN);
  }

  function toonKlanten() {
    const q = norm($('#k-zoek').value);
    const v = vandaagIso();
    const lijst = adressen().filter((a) => !q || [a.klant, a.adres, a.telefoon].some((x) => norm(x).includes(q)))
      .sort((a, b) => String(a.klant || a.adres).localeCompare(String(b.klant || b.adres), 'nl', { sensitivity: 'base' }));
    if (!adressen().length) {
      $('#k-lijst').innerHTML = '<p class="leeg">Nog geen klanten bewaard. Vink bij een nieuwe rit "Klant onthouden" aan, dan komt de klant hier met adres en telefoon.</p>';
      return;
    }
    if (!lijst.length) { $('#k-lijst').innerHTML = '<p class="leeg">Geen klant gevonden.</p>'; return; }
    $('#k-lijst').innerHTML = `<p class="hint">${lijst.length} ${lijst.length === 1 ? 'klant' : 'klanten'}</p><div class="ritten">` + lijst.map((a) => {
      const sleutel = String(a.klant || '').toLowerCase();
      const volgende = sleutel && ritten().filter((r) => ritOpen(r) && String(r.klant || '').toLowerCase() === sleutel && r.datum >= v).sort((x, y) => x.datum.localeCompare(y.datum))[0];
      return `<article class="klant-kaart">
        <h3 class="klant">${esc(a.klant || 'Zonder naam')}</h3>
        ${a.adres ? `<a class="adres" href="${esc(kaartLink(a.adres))}" target="_blank" rel="noopener">📍 ${esc(a.adres)}</a>` : ''}
        ${a.telefoon ? `<p class="tel">${esc(a.telefoon)}</p>` : ''}
        ${volgende ? `<p class="hint">Volgende rit: ${esc((dagNaam(volgende.datum) || mooiDag(volgende.datum)).toLowerCase())} · ${esc(soortLabel(volgende.soort))}</p>` : ''}
        <div class="rit-knoppen vier">
          ${a.telefoon ? `<a class="knop klein" href="${esc(telLink(a.telefoon))}">📞 Bel</a>` : '<span class="knop klein uit" aria-hidden="true">📞 —</span>'}
          ${a.adres ? `<a class="knop klein" href="${esc(routeNaar(a.adres))}" target="_blank" rel="noopener">🗺 Route</a>` : '<span class="knop klein uit" aria-hidden="true">🗺 —</span>'}
          <button type="button" class="knop klein hoofd" data-klant-rit="${esc(a.id)}">+ Rit</button>
          <button type="button" class="knop klein ikoon gevaar-ikoon" data-klant-wis="${esc(a.id)}" aria-label="Klant wissen">🗑</button>
        </div>
      </article>`;
    }).join('') + '</div>';
  }

  function toon() {
    const nu = new Date();
    $('#stand').innerHTML = `Bijgewerkt: <b>${esc(nu.toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''))}, ${esc(nu.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' }))}</b>`;
    const n = achterstallig().length;
    $('#tab-achter').hidden = !n;
    $('#tab-achter').textContent = n;
    toonTaken();
    toonVandaag();
    toonRitten();
    toonKlanten();
  }

  // ---------- Tabbladen ----------
  function kiesTab(naam, scroll = true) {
    tab = naam;
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === naam)));
    for (const t of ['vandaag', 'ritten', 'taken', 'klanten']) $('#p-' + t).hidden = t !== naam;
    if (scroll) window.scrollTo({ top: 0 });
  }
  document.querySelector('.tabs').addEventListener('click', (e) => {
    const k = e.target.closest('[data-tab]');
    if (k) kiesTab(k.dataset.tab);
  });

  // ---------- Handelingen: taken ----------
  $('#tegels').addEventListener('click', (e) => {
    const k = e.target.closest('[data-filter]');
    if (!k) return;
    filter = filter === k.dataset.filter || k.dataset.filter === 'open' ? '' : k.dataset.filter;
    toon();
    $('#per-soort').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.addEventListener('change', async (e) => {
    const vink = e.target.closest('[data-klaar]');
    if (!vink) return;
    try { await doe({ op: 'klaar', id: vink.dataset.klaar, klaar: vink.checked }); if (vink.checked) toast('Afgevinkt ✓'); }
    catch (err) { if (err.message !== 'pin') { toast(err.message, true); toon(); } }
  });
  $('#nieuw').addEventListener('click', () => openFormulier(null));

  let bewerk = null;
  function openFormulier(t) {
    bewerk = t || null;
    const f = $('#f');
    f.soort.innerHTML = (staat.soorten || []).map((s) => `<option>${esc(s)}</option>`).join('');
    f.titel.value = t ? t.titel : '';
    let laatste = '';
    try { laatste = localStorage.getItem('werkbord-soort') || ''; } catch {}
    const soorten = staat.soorten || [];
    f.soort.value = t ? t.soort : soorten.includes(laatste) ? laatste : soorten.includes('Overige') ? 'Overige' : soorten[0] || '';
    f.tegen.value = t ? t.tegen : '';
    f.dringend.checked = Boolean(t && t.dringend);
    f.wachtOp.value = t ? t.wachtOp : '';
    f.notitie.value = t ? t.notitie : '';
    $('#f-titel').textContent = t ? 'Taak aanpassen' : 'Nieuwe taak';
    $('#f-bewaar').textContent = t ? 'Opslaan' : 'Toevoegen';
    $('#f-wis').hidden = !t;
    $('#f-fout').textContent = '';
    $('#formulier').showModal();
    if (!t) f.titel.focus();
  }
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const taak = { titel: f.titel.value, soort: f.soort.value, tegen: f.tegen.value, dringend: f.dringend.checked, wachtOp: f.wachtOp.value, notitie: f.notitie.value };
    try {
      await doe(bewerk ? { op: 'wijzig', id: bewerk.id, taak } : { op: 'nieuw', taak });
      if (!bewerk) { try { localStorage.setItem('werkbord-soort', taak.soort); } catch {} }
      $('#formulier').close();
      toast(bewerk ? 'Opgeslagen' : 'Taak toegevoegd');
    } catch (err) { if (err.message !== 'pin') $('#f-fout').textContent = err.message; }
  });
  $('#f-wis').addEventListener('click', async () => {
    if (!bewerk || !confirm('Deze taak wissen?')) return;
    try { await doe({ op: 'wis', id: bewerk.id }); $('#formulier').close(); toast('Taak gewist'); }
    catch (err) { if (err.message !== 'pin') $('#f-fout').textContent = err.message; }
  });

  // ---------- Handelingen: ritten, klanten, navigatie ----------
  const zoekRit = (id) => ritten().find((r) => r.id === id);
  async function verschuif(id, stap) {
    const r = zoekRit(id);
    if (!r) return;
    const alle = ritVanDag(r.datum);
    const ids = alle.filter(ritOpen).map((x) => x.id);
    const i = ids.indexOf(id), j = i + stap;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await probeer({ op: 'ritVolgorde', datum: r.datum, ids: [...ids, ...alle.filter((x) => !ritOpen(x)).map((x) => x.id)] });
  }

  document.addEventListener('click', async (e) => {
    const k = (s) => e.target.closest(s);
    let el;
    if (k('[data-sluit]')) { k('[data-sluit]').closest('dialog').close(); return; }
    if ((el = k('[data-open]'))) { openFormulier((staat.taken || []).find((t) => t.id === el.dataset.open)); return; }
    if ((el = k('[data-ga]'))) {
      const doel = el.dataset.ga;
      if (doel === 'ritten') { gekozenDag = vandaagIso(); week = 0; toonRitten(); kiesTab('ritten'); }
      else if (doel === 'morgen') { naarDag(dagPlus(vandaagIso(), 1)); }
      else if (doel === 'achter') { kiesTab('ritten'); $('#r-achter').scrollIntoView({ block: 'start' }); }
      else if (doel === 'taken') { filter = ''; toon(); kiesTab('taken'); }
      else if (doel === 'dringend') { filter = 'dringend'; toon(); kiesTab('taken', false); $('#per-soort').scrollIntoView({ block: 'start' }); }
      return;
    }
    if (k('[data-nieuwe-rit]')) { openRit(null, { datum: tab === 'ritten' && gekozenDag >= vandaagIso() ? gekozenDag : vandaagIso() }); return; }
    if ((el = k('[data-rit-open]'))) { const r = zoekRit(el.dataset.ritOpen); if (r) openRit(r); return; }
    if ((el = k('[data-rit-klaar]'))) {
      const r = zoekRit(el.dataset.ritKlaar);
      el.disabled = true;
      if (r && await probeer({ op: 'ritKlaar', id: r.id, klaar: true })) vraagTerug(r);
      return;
    }
    if ((el = k('[data-rit-terug]'))) { await probeer({ op: 'ritKlaar', id: el.dataset.ritTerug, klaar: false }, 'Teruggezet'); return; }
    if ((el = k('[data-rit-op]'))) { await verschuif(el.dataset.ritOp, -1); return; }
    if ((el = k('[data-rit-neer]'))) { await verschuif(el.dataset.ritNeer, 1); return; }
    if ((el = k('[data-dag]'))) { gekozenDag = el.dataset.dag; toonRitten(); return; }
    if (k('[data-dag-ander]')) {
      $('#r-ander-veld').hidden = false; $('#r-ander').value = gekozenDag; $('#r-ander').focus();
      try { $('#r-ander').showPicker(); } catch {}
      return;
    }
    if ((el = k('[data-klant-rit]'))) {
      const a = adressen().find((x) => x.id === el.dataset.klantRit);
      if (a) openRit(null, { datum: vandaagIso(), klant: a.klant, adres: a.adres, telefoon: a.telefoon, onthouden: true });
      return;
    }
    if ((el = k('[data-klant-wis]'))) {
      const a = adressen().find((x) => x.id === el.dataset.klantWis);
      if (a && confirm(`${a.klant || 'Deze klant'} uit het adresboek wissen? Geplande ritten blijven staan.`)) await probeer({ op: 'adresWis', id: a.id }, 'Klant gewist');
    }
  });
  function naarDag(iso) {
    gekozenDag = iso;
    week = Math.floor(verschil(vandaagIso(), iso) / 7);
    toonRitten();
    kiesTab('ritten');
  }
  $('#week-terug').addEventListener('click', () => { week -= 1; gekozenDag = dagPlus(vandaagIso(), week * 7); toonRitten(); });
  $('#week-verder').addEventListener('click', () => { week += 1; gekozenDag = dagPlus(vandaagIso(), week * 7); toonRitten(); });
  $('#r-ander').addEventListener('change', (e) => {
    if (!isDag(e.target.value)) return;
    $('#r-ander-veld').hidden = true;
    naarDag(e.target.value);
  });
  $('#k-zoek').addEventListener('input', toonKlanten);
  for (const id of ['#v-route', '#r-route']) {
    $(id).addEventListener('click', (e) => { if (!e.currentTarget.getAttribute('href')) { e.preventDefault(); toast('Geen ritten met adres om te rijden.'); } });
  }

  // ---------- Rit-formulier ----------
  let ritBewerk = null;
  let ritDatum = '';
  const rf = $('#rf');

  function dagKnoppen(doel, begin, aantal, gekozen, attr) {
    const dagen = Array.from({ length: aantal }, (_, i) => dagPlus(begin, i));
    const buiten = gekozen && !dagen.includes(gekozen);
    doel.innerHTML = dagen.map((iso) => `<button type="button" class="dag" ${attr}="${iso}" aria-pressed="${iso === gekozen}"><span>${esc(dagNaam(iso) || opmaak(iso, { weekday: 'short' }))}</span><small>${esc(opmaak(iso, { day: 'numeric', month: 'short' }))}</small></button>`).join('')
      + `<button type="button" class="dag" ${attr}-ander aria-pressed="${Boolean(buiten)}"><span>${buiten ? esc(opmaak(gekozen, { weekday: 'short' })) : 'Andere'}</span><small>${buiten ? esc(opmaak(gekozen, { day: 'numeric', month: 'short' })) : 'kies dag'}</small></button>`;
  }
  function toonRitDagen() { dagKnoppen($('#rf-dagen'), vandaagIso(), 7, ritDatum, 'data-rf-dag'); }

  function openRit(r, voor = {}) {
    ritBewerk = r || null;
    const w = r || { soort: 'ophalen', uur: '', klant: '', adres: '', telefoon: '', wat: '', notitie: '', ...voor };
    rf.reset();
    rf.soort.value = w.soort === 'brengen' ? 'brengen' : 'ophalen';
    ritDatum = isDag(w.datum) ? w.datum : vandaagIso();
    rf.uur.value = w.uur || '';
    rf.klant.value = w.klant || '';
    rf.adres.value = w.adres || '';
    rf.telefoon.value = w.telefoon || '';
    rf.wat.value = w.wat || '';
    rf.notitie.value = w.notitie || '';
    rf.ander.value = '';
    $('#rf-ander-veld').hidden = true;
    const bekend = vindKlant(rf.klant.value);
    rf.onthouden.checked = Boolean(voor.onthouden || bekend);
    toonOnthoud();
    $('#rf-titel').textContent = r ? 'Rit aanpassen' : 'Nieuwe rit';
    $('#rf-bewaar').textContent = r ? 'Opslaan' : 'Toevoegen';
    $('#rf-wis').hidden = !r;
    ritFout('');
    $('#rf-sugg').hidden = true;
    toonRitDagen();
    $('#ritform').showModal();
    $('#ritform .f-inhoud').scrollTop = 0;
  }
  function ritFout(t) {
    $('#rf-fout').textContent = t;
    $('#rf-fout').hidden = !t;
    if (!t) { $('#rf-veldfout').hidden = true; rf.klant.removeAttribute('aria-invalid'); rf.adres.removeAttribute('aria-invalid'); }
  }
  for (const veld of [rf.klant, rf.adres]) veld.addEventListener('input', () => { if (rf.klant.value.trim() || rf.adres.value.trim()) ritFout(''); });
  const vindKlant = (naam) => { const q = String(naam || '').trim().toLowerCase(); return q ? adressen().find((a) => String(a.klant || '').trim().toLowerCase() === q) : null; };
  function toonOnthoud() {
    $('#rf-onthoud-tekst').textContent = vindKlant(rf.klant.value) ? 'Klant onthouden (adresboek bijwerken)' : 'Klant onthouden in adresboek';
  }
  function toonSuggesties() {
    const q = rf.klant.value.trim().toLowerCase();
    const box = $('#rf-sugg');
    if (!q) { box.hidden = true; return; }
    const nq = norm(q);
    const lijst = adressen().filter((a) => String(a.klant || '').trim().toLowerCase() !== q && nq && [a.klant, a.adres, a.telefoon].some((x) => norm(x).includes(nq))).slice(0, 5);
    box.hidden = !lijst.length;
    box.innerHTML = lijst.map((a) => `<button type="button" class="sugg" data-sugg="${esc(a.id)}"><b>${esc(a.klant)}</b><span>${esc(a.adres || a.telefoon || '')}</span></button>`).join('');
  }
  rf.klant.addEventListener('input', () => {
    const a = vindKlant(rf.klant.value);
    if (a) {
      if (!rf.adres.value.trim()) rf.adres.value = a.adres || '';
      if (!rf.telefoon.value.trim()) rf.telefoon.value = a.telefoon || '';
      rf.onthouden.checked = true;
      ritFout('');
    }
    toonSuggesties(); toonOnthoud();
  });
  $('#rf-sugg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sugg]');
    const a = b && adressen().find((x) => x.id === b.dataset.sugg);
    if (!a) return;
    rf.klant.value = a.klant || '';
    rf.adres.value = a.adres || '';
    rf.telefoon.value = a.telefoon || '';
    rf.onthouden.checked = true;
    $('#rf-sugg').hidden = true;
    toonOnthoud();
    rf.wat.focus();
  });
  $('#rf-dagen').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rf-dag]');
    if (b) { ritDatum = b.dataset.rfDag; $('#rf-ander-veld').hidden = true; toonRitDagen(); return; }
    if (e.target.closest('[data-rf-dag-ander]')) {
      $('#rf-ander-veld').hidden = false; rf.ander.value = ritDatum; rf.ander.focus();
      try { rf.ander.showPicker(); } catch {}
    }
  });
  rf.ander.addEventListener('change', () => { if (isDag(rf.ander.value)) { ritDatum = rf.ander.value; toonRitDagen(); } });

  rf.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rit = { soort: rf.soort.value, datum: ritDatum, uur: rf.uur.value, klant: rf.klant.value.trim(), adres: rf.adres.value.trim(), telefoon: rf.telefoon.value.trim(), wat: rf.wat.value.trim(), notitie: rf.notitie.value.trim() };
    if (!isDag(rit.datum)) { ritFout('Kies een dag.'); return; }
    if (!rit.klant && !rit.adres) {
      ritFout('Klant of adres verplicht.');
      $('#rf-veldfout').hidden = false;
      rf.klant.setAttribute('aria-invalid', 'true'); rf.adres.setAttribute('aria-invalid', 'true');
      rf.klant.scrollIntoView({ block: 'center' }); rf.klant.focus();
      return;
    }
    const onthouden = rf.onthouden.checked;
    const knop = $('#rf-bewaar'); knop.disabled = true;
    try {
      await doe(ritBewerk ? { op: 'ritWijzig', id: ritBewerk.id, rit, onthouden } : { op: 'ritNieuw', rit, onthouden });
      $('#ritform').close();
      toast(ritBewerk ? 'Rit opgeslagen' : `Rit gepland: ${dagNaam(rit.datum) || mooiDag(rit.datum)}`);
      if (tab === 'ritten' || rit.datum !== vandaagIso()) naarDag(rit.datum);
    } catch (err) { if (err.message !== 'pin') ritFout(err.message); }
    finally { knop.disabled = false; }
  });
  $('#rf-wis').addEventListener('click', async () => {
    if (!ritBewerk || !confirm(`Rit bij ${ritBewerk.klant || ritBewerk.adres || 'deze klant'} wissen?`)) return;
    try { await doe({ op: 'ritWis', id: ritBewerk.id }); $('#ritform').close(); toast('Rit gewist'); }
    catch (err) { if (err.message !== 'pin') ritFout(err.message); }
  });

  // ---------- Na "Gedaan" van een ophaling: terugbrengen plannen ----------
  let terugRit = null;
  function vraagTerug(r) {
    if (r.soort === 'brengen') { toast('Gedaan ✓'); return; }
    const sleutel = String(r.klant || r.adres || '').toLowerCase();
    const al = ritten().find((x) => x.id !== r.id && x.soort === 'brengen' && ritOpen(x) && x.datum >= r.datum && String(x.klant || x.adres || '').toLowerCase() === sleutel);
    if (al) { toast(`Gedaan ✓ Terugbrengen staat al op ${(dagNaam(al.datum) || mooiDag(al.datum)).toLowerCase()}`); return; }
    terugRit = r;
    $('#terug-wie').textContent = `${r.klant || r.adres}: wanneer brengen we het terug?`;
    $('#terug-fout').textContent = '';
    $('#terug-ander-veld').hidden = true;
    const basis = r.datum > vandaagIso() ? r.datum : vandaagIso();
    dagKnoppen($('#terug-dagen'), dagPlus(basis, 1), 7, '', 'data-terug-dag');
    $('#terug').showModal();
  }
  async function planTerug(datum) {
    if (!terugRit || !isDag(datum)) return;
    try {
      await doe({ op: 'ritKopie', id: terugRit.id, datum, soort: 'brengen' });
      $('#terug').close();
      toast(`Terugbrengen gepland: ${dagNaam(datum) || mooiDag(datum)}`);
    } catch (err) { if (err.message !== 'pin') $('#terug-fout').textContent = err.message; }
  }
  $('#terug-dagen').addEventListener('click', (e) => {
    const b = e.target.closest('[data-terug-dag]');
    if (b) { planTerug(b.dataset.terugDag); return; }
    if (e.target.closest('[data-terug-dag-ander]')) {
      $('#terug-ander-veld').hidden = false; $('#terug-ander').focus();
      try { $('#terug-ander').showPicker(); } catch {}
    }
  });
  $('#terug-ander').addEventListener('change', (e) => planTerug(e.target.value));
  $('#terug').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $('#terug').addEventListener('close', () => { terugRit = null; });

  // Bij terugkeren naar de app: de laatste stand ophalen (een ander toestel kan iets gewijzigd hebben).
  document.addEventListener('visibilitychange', () => { if (!document.hidden && pin && !$('#app').hidden && !document.querySelector('dialog[open]')) laad().catch(() => {}); });

  if (pin) laad().catch((err) => { if (err.message !== 'pin') vergrendel(err.message); });
  else vergrendel('');
})();
