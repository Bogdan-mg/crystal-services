// Tijdelijke melding (balk en pop-up) op alle pagina's, gebruikt door elke pagina in public/.
// Loopt vanzelf af: na de dag TOT is er niets meer te zien. Voor een nieuwe sluiting enkel dit bestand aanpassen.
(function () {
  try {
    var VAN = '2026-12-22', TOT = '2027-01-03', SLEUTEL = 'cs-pop-eindejaar-2026';
    var d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());
    if (d < VAN || d > TOT) return;
    var en = document.documentElement.lang === 'en';
    var T = en ? {
      balk: '<strong>Closed</strong> 23 to 27 December and 30 December to 3 January. <strong>Open</strong> on Monday 28 and Tuesday 29 December. The <strong>self-service laundromat stays open</strong> every day, 8am to 10pm.',
      titel: 'Holiday opening days', knop: 'OK', slot: 'Happy holidays!',
      rijen: [['Closed', '23 to 27 December'], ['Open', 'Mon 28 and Tue 29 December'], ['Closed', '30 December to 3 January'], ['Open again', 'from Monday 4 January'], ['Laundromat', 'stays open, every day 8am to 10pm']]
    } : {
      balk: '<strong>Gesloten</strong> van 23 t.e.m. 27 december en van 30 december t.e.m. 3 januari. <strong>Open</strong> op maandag 28 en dinsdag 29 december. Het <strong>zelfbedieningswassalon blijft open</strong>, elke dag van 8:00 tot 22:00.',
      titel: 'Openingsdagen eindejaar', knop: 'Begrepen', slot: 'Prettige feesten!',
      rijen: [['Gesloten', '23 t.e.m. 27 december'], ['Open', 'ma 28 en di 29 december'], ['Gesloten', '30 december t.e.m. 3 januari'], ['Weer open', 'vanaf maandag 4 januari'], ['Wassalon', 'blijft open, elke dag van 8:00 tot 22:00']]
    };

    var balk = document.createElement('div');
    balk.id = 'cs-melding';
    balk.setAttribute('role', 'status');
    balk.style.cssText = 'background:#B3261E;color:#fff;text-align:center;padding:12px 16px;font-size:16px;line-height:1.4';
    balk.innerHTML = T.balk;
    document.body.insertBefore(balk, document.body.firstChild);

    try { if (sessionStorage.getItem(SLEUTEL)) return; } catch (e) {}
    var rijen = T.rijen.map(function (r, i) {
      return '<div style="display:flex;gap:12px;padding:11px 0;border-top:1px solid #D5DBE6;text-align:left;line-height:1.35">' +
        '<strong style="flex:0 0 102px;color:' + (i % 2 || i > 3 ? '#0B6B42' : '#B3261E') + '">' + r[0] + '</strong><span>' + r[1] + '</span></div>';
    }).join('');
    var o = document.createElement('div');
    o.setAttribute('role', 'dialog');
    o.setAttribute('aria-modal', 'true');
    o.setAttribute('aria-labelledby', 'cs-pop-titel');
    o.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(8,20,48,.6);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto';
    o.innerHTML = '<div style="background:#fff;color:#1B2422;max-width:420px;width:100%;margin:auto;border-radius:14px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,.3);text-align:center;font-size:17px">' +
      '<h2 id="cs-pop-titel" style="margin:0 0 14px;font-size:24px;line-height:1.2;color:#0E1F42">' + T.titel + '</h2>' + rijen +
      '<p style="margin:0;padding:14px 0 18px;border-top:1px solid #D5DBE6">' + T.slot + '</p>' +
      '<button type="button" style="background:#0E1F42;color:#fff;border:0;border-radius:999px;padding:12px 28px;font-size:16px;font-weight:600;cursor:pointer;min-height:44px">' + T.knop + '</button></div>';
    var toets = function (e) { if (e.key === 'Escape') sluit(); };
    var sluit = function () {
      o.remove();
      document.removeEventListener('keydown', toets);
      try { sessionStorage.setItem(SLEUTEL, '1'); } catch (e) {}
    };
    o.addEventListener('click', function (e) { if (e.target === o || e.target.tagName === 'BUTTON') sluit(); });
    document.addEventListener('keydown', toets);
    document.body.appendChild(o);
    o.querySelector('button').focus();
  } catch (e) {}
})();
