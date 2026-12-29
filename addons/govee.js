/* Carriageworks "Govee sensors" add-on: shows the temperature and humidity from your Govee thermometers.
   Load: https://tymondomanko.github.io/venue-scroller-cw/addons/govee.js   (or all.js, which has everything)
   Readings come from the shared data worker's /govee/sensors route. Enter the Govee API key in the widget settings
   (it's stored in this browser's setup and backups, not in this file), or leave it blank to use the worker's GOVEE_API_KEY secret.
   Tick "Use sample readings" to lay out a screen before the worker has the key. */
(function () {
  var SAMPLE = { sample: true, updated: new Date().toISOString(), sensors: [
    { id: 's1', name: 'Gallery 1', tempC: 21.4, humidity: 48, online: true },
    { id: 's2', name: 'Gallery 2', tempC: 22.1, humidity: 52, online: true },
    { id: 's3', name: 'Store room', tempC: 19.8, humidity: 61, online: true },
    { id: 's4', name: 'Loading dock', tempC: 24.6, humidity: 44, online: false }
  ] };

  // "Govee device name | name on screen" per line; "name |" with nothing after the bar hides that sensor
  function labels(text) {
    var map = {};
    String(text || '').split('\n').forEach(function (l) {
      var p = l.split('|'); if (p.length < 2 || !p[0].trim()) return;
      map[p[0].trim().toLowerCase()] = p[1].trim();
    });
    return map;
  }
  // readings fetched with a key typed into a widget: one cache per key, refreshed every 2 minutes
  var own = {};
  function load(w, ctx, done) {
    var key = String(w.apiKey || '').trim(), base = (ctx.proxy || '').replace(/\/+$/, '');
    if (!key || w.sample) return;
    var c = own[key] || (own[key] = { at: 0, busy: false, data: null });
    if (c.busy || Date.now() - c.at < 12e4) return;
    c.busy = true; c.at = Date.now();
    (base ? fetch(base + '/govee/sensors', { headers: { 'X-Govee-Key': key } }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return r.ok ? j : { error: j.error || 'HTTP ' + r.status }; });
    }) : Promise.resolve({ error: 'No data worker set' })).catch(function (e) { return { error: String(e.message || e) }; })
      .then(function (d) { c.data = d; c.busy = false; done(); });
  }
  function pick(w, ctx) {
    var key = String(w.apiKey || '').trim();
    var d = w.sample ? SAMPLE : key ? (own[key] || {}).data : ctx.data('goveeSensors');
    if (!d) return { wait: true };
    if (d.error) return { error: d.error };
    var map = labels(w.names), lo = +w.low, hi = +w.high, f = w.unit === '°F';
    var list = (d.sensors || []).map(function (s) {
      var key = String(s.name || '').toLowerCase(), label = key in map ? map[key] : s.name;
      if (!label) return null;
      var t = typeof s.tempC === 'number' ? s.tempC : null, state = '';
      if (t !== null && s.online !== false) state = t < lo ? 'cold' : t > hi ? 'hot' : 'ok';
      return { label: label, t: t === null ? null : f ? t * 9 / 5 + 32 : t, h: typeof s.humidity === 'number' ? s.humidity : null, off: s.online === false, state: state };
    }).filter(Boolean);
    return { list: list };
  }
  function body(w, ctx) {
    var r = pick(w, ctx);
    if (r.wait) return '<div class="cwg-none">Reading sensors…</div>';
    if (r.error) return '<div class="cwg-none">Sensors unavailable<br><small>' + ctx.esc(r.error) + '</small></div>';
    if (!r.list.length) return '<div class="cwg-none">No Govee thermometers found</div>';
    var unit = w.unit === '°F' ? '°F' : '°C';
    return r.list.map(function (s) {
      var temp = s.t === null || s.off ? '–' : ctx.esc(s.t.toFixed(1)) + '<span>' + unit + '</span>';
      var hum = w.humidity === false ? '' : '<div class="cwg-hum">' + (s.off ? 'offline' : s.h === null ? '' : ctx.esc(Math.round(s.h)) + '% humidity') + '</div>';
      return '<div class="cwg-tile cwg-' + (s.off ? 'off' : s.state) + '"><div class="cwg-name">' + ctx.esc(s.label) + '</div><div class="cwg-temp">' + temp + '</div>' + hum + '</div>';
    }).join('');
  }

  function refresh(el, w, ctx) {
    var box = el.classList && el.classList.contains('cwg') ? el : el.querySelector('.cwg');   // the screen passes the widget's own root element
    if (!box) return;
    load(w, ctx, function () { var h = body(w, ctx); if (box._html !== h) { box._html = h; box.innerHTML = h; } });
  }

  VenueScroller.addon({
    id: 'cw-govee',
    name: 'CW Govee sensors',
    version: '1.0.0',
    data: {
      id: 'goveeSensors', every: 120,
      async fetch(ctx) {
        var base = (ctx.proxy || '').replace(/\/+$/, '');
        if (!base) return { error: 'No data worker set' };
        var r = await fetch(base + '/govee/sensors');
        var j = await r.json().catch(function () { return {}; });
        if (!r.ok) return { error: j.error || 'HTTP ' + r.status };
        return j;
      }
    },
    widgets: {
      cwGovee: {
        label: 'CW Govee sensors',
        // widgets with their own key or sample readings don't read the shared fetch, so it only runs if one needs the worker's key
        uses: function (w) { return w.sample || String(w.apiKey || '').trim() ? [] : ['goveeSensors']; },
        defaults: { w: 44, h: 16, size: 36, apiKey: '', unit: '°C', humidity: true, low: 18, high: 25, names: '', sample: false, color: '' },
        fields: [
          ['apiKey', 'Govee API key (blank = use the data worker\'s key). Stored in this setup, so anyone who can open the screen maker or a backup can see it', 'password'],
          ['unit', 'Temperature unit', 'sel', ['°C', '°F']],
          ['humidity', 'Show humidity', 'chk'],
          ['low', 'Blue below this temperature (°C)', 'num'],
          ['high', 'Red above this temperature (°C)', 'num'],
          ['names', 'Rename sensors (Govee name | name on screen, one per line; leave the right side blank to hide one)', 'area'],
          ['sample', 'Use sample readings (for setting up)', 'chk'],
          ['size', 'Size (px)', 'num'],
          ['color', 'Colour', 'color']
        ],
        mount(el, w, ctx) { refresh(el, w, ctx); },
        // widgets with their own key fetch for themselves; update the tiles when new readings arrive
        tick(el, w, ctx) { refresh(el, w, ctx); },
        render(w, ctx, page) {
          return '<div class="cwg" style="font-size:calc(var(--k) * ' + (+w.size || 36) + 'px);color:' + ctx.esc(w.color || page.ink) + '">' + body(w, ctx) + '</div>';
        }
      }
    },
    templates: {
      cwGovee: { name: 'CW Govee sensors', make: function (W) { return [W('cwGovee', 2, 4, 44, 16)]; } }
    },
    css: '.cwg{height:100%;display:grid;grid-template-columns:repeat(auto-fit,minmax(7em,1fr));grid-auto-rows:1fr;gap:.4em;font-weight:600}' +
      '.cwg-tile{display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;background:rgba(255,255,255,.08);border-radius:.4em;padding:.3em;border-bottom:.15em solid #3ddc84;min-width:0}' +
      '.cwg-cold{border-color:#4aa3ff}.cwg-hot{border-color:#ff5a3d}.cwg-off{border-color:#888;opacity:.55}' +
      '.cwg-name{font-size:.55em;letter-spacing:.08em;text-transform:uppercase;opacity:.8;font-weight:700}' +
      '.cwg-temp{font-size:1.9em;font-weight:800;line-height:1.05;font-variant-numeric:tabular-nums}.cwg-temp span{font-size:.45em;opacity:.7;margin-left:.1em}' +
      '.cwg-hum{font-size:.6em;opacity:.8}.cwg-none{grid-column:1/-1;align-self:center;text-align:center;opacity:.6}'
  });
})();
