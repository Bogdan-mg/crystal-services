// Script van de website, gedeeld door alle pagina's in public/.
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var gt = function () { if (window.gtag) window.gtag.apply(null, arguments); };

  // ---- Menu op de gsm ----
  $('menuk').addEventListener('click', function () {
    this.setAttribute('aria-expanded', $('nav').classList.toggle('uitg'));
  });

  // ---- Nu open of gesloten, altijd Belgische tijd ----
  // Tijdelijke sluiting van het atelier, van en tot en met. De balk en pop-up staan in melding.js.
  var DICHT = [['2026-12-23', '2026-12-27'], ['2026-12-30', '2027-01-03']];
  var DAG = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  var MND = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  var iso = function (d) { return d.toISOString().slice(0, 10); };
  // Belgische feestdagen, met Pasen berekend
  function feestdagen(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100;
    var h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    var l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451), q = h + l - 7 * m + 114;
    var pasen = Date.UTC(y, Math.floor(q / 31) - 1, q % 31 + 1);
    return ['01-01', '05-01', '07-21', '08-15', '11-01', '11-11', '12-25'].concat([1, 39, 50].map(function (n) {
      return iso(new Date(pasen + n * 864e5)).slice(5);
    }));
  }
  function status(soort) {
    var p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    var uur = +p.hour + p.minute / 60, vandaag = Date.UTC(p.year, p.month - 1, p.day), sluit = soort === 'w' ? 22 : 18;
    var dag = function (i) { return new Date(vandaag + i * 864e5); };
    var open = function (i) {
      if (soort === 'w') return true;
      var d = dag(i), w = d.getUTCDay(), s = iso(d);
      return w > 0 && w < 6 && feestdagen(d.getUTCFullYear()).indexOf(s.slice(5)) < 0 &&
        !DICHT.some(function (x) { return s >= x[0] && s <= x[1]; });
    };
    if (open(0) && uur >= 8 && uur < sluit) return [true, 'Nu open tot ' + sluit + ' uur'];
    var i = open(0) && uur < 8 ? 0 : 1;
    while (i && !open(i)) i++;
    var d = dag(i);
    return [false, 'Nu gesloten. Opent ' + (!i ? 'vandaag' : i === 1 ? 'morgen' : i < 7 ? DAG[d.getUTCDay()] : d.getUTCDate() + ' ' + MND[d.getUTCMonth()]) + ' om 8 uur'];
  }
  function klok() {
    $$('[data-st]').forEach(function (x) {
      var s = status(x.getAttribute('data-st'));
      x.textContent = s[1];
      x.classList.toggle('open', s[0]);
    });
  }
  try { klok(); setInterval(klok, 6e4); } catch (e) {}

  // ---- Zoeken op de vragenpagina ----
  var zoek = $('zoek');
  if (zoek) {
    var plat = function (s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
    zoek.addEventListener('input', function () {
      var w = plat(zoek.value).split(/\s+/).filter(Boolean), n = 0;
      $$('.groep').forEach(function (g) {
        var hier = 0;
        g.querySelectorAll('details').forEach(function (d) {
          var t = plat(d.textContent), ok = w.every(function (x) { return t.indexOf(x) >= 0; });
          d.hidden = !ok; hier += ok ? 1 : 0;
        });
        g.hidden = !hier; n += hier;
      });
      $('vtel').textContent = !w.length ? '' : n === 1 ? '1 vraag gevonden' : n + ' vragen gevonden';
      $('vniets').hidden = n > 0;
    });
  }

  // ---- Formulieren: contact en offerte, allebei via /api/contact ----
  // Token tegen bots: opgehaald bij het laden, meegestuurd bij het versturen.
  var forms = $$('form[data-form]'), token = null;
  function haalToken() {
    return fetch('/api/contact-token', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.token) token = j.token; return token; })
      .catch(function () { return null; });
  }
  if (forms.length) haalToken();
  forms.forEach(function (f) {
    var st = f.querySelector('.status'), knop = f.querySelector('button'), FOUT = 'Het bericht kon niet verstuurd worden. Bel ons gerust op 0494 40 38 41.';
    var toon = function (soort, tekst) { st.className = 'status ' + soort; st.textContent = tekst; };
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = {};
      new FormData(f).forEach(function (x, k) { v[k] = String(x || '').trim(); });
      if (f.getAttribute('data-form') === 'offerte') {
        v.message = 'Aanvraag offerte voor een zaak\nZaak: ' + v.zaak + '\n\n' + v.message;
        delete v.zaak;
      }
      var label = knop.textContent;
      toon('', ''); knop.disabled = true; knop.textContent = 'Versturen...';
      (token ? Promise.resolve(token) : haalToken()).then(function (t) {
        v.token = t || '';
        return fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) });
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) return toon('err', j.error || FOUT);
          toon('ok', 'Bedankt! Uw bericht is verstuurd. Wij antwoorden zo snel mogelijk.');
          gt('event', 'generate_lead', { method: f.getAttribute('data-form') === 'offerte' ? 'offerteformulier' : 'contactformulier' });
          f.reset(); token = null; haalToken();
        });
      }).catch(function () { toon('err', FOUT); }).then(function () { knop.disabled = false; knop.textContent = label; });
    });
  });

  // ---- Google-kaart pas laden als de bezoeker erom vraagt ----
  document.addEventListener('click', function (e) {
    var k = e.target.closest('[data-kaart]');
    if (k) k.parentNode.innerHTML = '<iframe src="https://www.google.com/maps?q=Lodewijk+van+Berckenlaan+189,+2140+Borgerhout&output=embed" referrerpolicy="no-referrer-when-downgrade" title="Kaart Crystal Services" allowfullscreen></iframe>';
  });

  // ---- Chat: vragen gaan naar /api/chat ----
  var chat = $('chat'), log = $('clog'), veld = $('ctxt'), wie = null, bezig = false, gesprek = [];
  function toonChat(o) {
    chat.hidden = !o;
    $$('.chatb').forEach(function (b) { b.setAttribute('aria-expanded', o); });
    if (o) veld.focus(); else if (wie) wie.focus();
  }
  $$('.chatb').forEach(function (b) { b.addEventListener('click', function () { wie = b; toonChat(chat.hidden); }); });
  $('chatx').addEventListener('click', function () { toonChat(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !chat.hidden) toonChat(false); });
  function zeg(tekst, van) {
    var p = document.createElement('p');
    p.textContent = tekst; if (van) p.className = van;
    log.appendChild(p); log.scrollTop = log.scrollHeight;
    return p;
  }
  function vraag(tekst) {
    if (bezig || !tekst) return;
    bezig = true;
    zeg(tekst, 'ik'); gesprek.push({ rol: 'klant', tekst: tekst });
    var wacht = zeg('...');
    fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ berichten: gesprek.slice(-12), pagina: location.pathname }) })
      .then(function (r) { return r.json(); }).then(function (d) { return d.antwoord || d.error; }).catch(function () {})
      .then(function (a) {
        a = a || 'Sorry, er ging iets mis. Bel 0494 40 38 41 of mail info@crystal-services.be, dan helpen wij u verder.';
        wacht.textContent = a; gesprek.push({ rol: 'bot', tekst: a });
        log.scrollTop = log.scrollHeight; bezig = false;
      });
  }
  $('csn').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) vraag(b.getAttribute('data-q')); });
  $('cform').addEventListener('submit', function (e) {
    e.preventDefault();
    if (bezig) return;
    var v = veld.value.trim(); veld.value = ''; vraag(v);
  });

  // ---- Cookiemelding ----
  var box = $('cookies'), keuze = null;
  try { keuze = localStorage.getItem('cs-cookies'); } catch (e) {}
  if (!keuze) box.hidden = false;
  function kies(ja) {
    var s = ja ? 'granted' : 'denied';
    try { localStorage.setItem('cs-cookies', ja ? 'ja' : 'nee'); } catch (e) {}
    gt('consent', 'update', { ad_storage: s, ad_user_data: s, ad_personalization: s, analytics_storage: s });
    if (ja && window.csLaadGoogle) window.csLaadGoogle();
    box.hidden = true;
  }
  $('cja').addEventListener('click', function () { kies(true); });
  $('cnee').addEventListener('click', function () { kies(false); });
  document.addEventListener('click', function (e) {
    // "Cookie-instellingen": de keuze opnieuw maken of intrekken
    var c = e.target.closest('[data-cookies]');
    if (c) { e.preventDefault(); box.hidden = false; $('cnee').focus(); return; }
    // Bellen of mailen telt ook als contact voor de advertentie
    var a = e.target.closest('a[href^="tel:"], a[href^="mailto:"]');
    if (a) gt('event', 'contact', { method: a.href.indexOf('tel:') === 0 ? 'telefoon' : 'e-mail' });
  });
})();
