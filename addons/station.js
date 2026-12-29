/* Carriageworks "Weather station" add-on: live readings from a Weather Underground personal weather station (the Holman station).
   Load: https://tymondomanko.github.io/venue-scroller-cw/addons/station.js   (or all.js, which has everything)
   Readings come from the shared data worker's /pws/current route. Enter the station ID (and the API key, which is stored in this
   browser's setup and backups, not in this file) in the widget settings, or leave the key blank to use the worker's PWS_API_KEY secret.
   Tick "Use sample readings" to lay out a screen before the station is set up. */
(function () {
  var SAMPLE = { sample: true, updated: new Date().toISOString(), observed: new Date().toISOString(), station: { id: 'SAMPLE', name: 'Sample station' },
    tempC: 24.3, feelsC: 25.1, dewPointC: 16, humidity: 61, windKmh: 12, gustKmh: 22, windDir: 200, pressureHpa: 1012.3, rainRateMmh: 0, rainTodayMm: 1.2, uv: 3.2, solarWm2: 410 };
  var DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  var cache = {};   // one per station + key, refreshed every 2 minutes

  function load(w, ctx, done) {
    var id = String(w.stationId || '').trim().toUpperCase(), key = String(w.apiKey || '').trim(), base = (ctx.proxy || '').replace(/\/+$/, '');
    if (!id || w.sample) return;
    var ck = id + '|' + key, c = cache[ck] || (cache[ck] = { at: 0, busy: false, data: null });
    if (c.busy || Date.now() - c.at < 12e4) return;
    c.busy = true; c.at = Date.now();
    (base ? fetch(base + '/pws/current?stationId=' + encodeURIComponent(id), { headers: key ? { 'X-PWS-Key': key } : {} }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return r.ok ? j : { error: j.error || 'HTTP ' + r.status }; });
    }) : Promise.resolve({ error: 'No data worker set' })).catch(function (e) { return { error: String(e.message || e) }; })
      .then(function (d) { c.data = d; c.busy = false; done(); });
  }
  function pick(w) {
    if (w.sample) return SAMPLE;
    var id = String(w.stationId || '').trim().toUpperCase();
    if (!id) return { error: 'Enter the station ID in the widget settings' };
    return (cache[id + '|' + String(w.apiKey || '').trim()] || {}).data;
  }
  function ago(iso) {
    var m = Math.round((Date.now() - new Date(iso).getTime()) / 6e4);
    return isNaN(m) ? '' : m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago';
  }
  function body(w, ctx) {
    var d = pick(w), e = ctx.esc;
    if (!d) return '<div class="cws-none">Reading the station…</div>';
    if (d.error) return '<div class="cws-none">Weather station unavailable<br><small>' + e(d.error) + '</small></div>';
    var f = w.unit === '°F', u = f ? '°F' : '°C', t = function (c) { return c == null ? '–' : e((f ? c * 9 / 5 + 32 : c).toFixed(1)); };
    var mph = w.speed === 'mph', sp = function (k) { return k == null ? '–' : e(Math.round(mph ? k / 1.609 : k)); }, su = mph ? 'mph' : 'km/h';
    var dir = typeof d.windDir === 'number' ? DIRS[Math.round(d.windDir / 22.5) % 16] : '';
    var stale = d.observed && Date.now() - new Date(d.observed).getTime() > 3e5 * 3;
    var tiles = [
      ['Feels like', t(d.feelsC) + '<span>' + u + '</span>'],
      ['Humidity', d.humidity == null ? '–' : e(Math.round(d.humidity)) + '<span>%</span>'],
      ['Wind', sp(d.windKmh) + '<span>' + su + ' ' + e(dir) + '</span>'],
      ['Gust', sp(d.gustKmh) + '<span>' + su + '</span>'],
      ['Rain today', d.rainTodayMm == null ? '–' : e(d.rainTodayMm.toFixed(1)) + '<span>mm</span>'],
      ['Pressure', d.pressureHpa == null ? '–' : e(Math.round(d.pressureHpa)) + '<span>hPa</span>']
    ];
    if (w.uv !== false && d.uv != null) tiles.push(['UV', e(Math.round(d.uv * 10) / 10)]);
    var name = w.title || (d.station || {}).name || (d.station || {}).id || "";
    return '<div class="cws-head">' + e(name) + '</div><div class="cws-temp">' + t(d.tempC) + '<span>' + u + '</span></div>' +
      '<div class="cws-grid">' + tiles.map(function (x) { return '<div class="cws-tile"><div class="cws-lab">' + x[0] + '</div><div class="cws-val">' + x[1] + '</div></div>'; }).join('') + '</div>' +
      '<div class="cws-foot' + (stale ? ' cws-stale' : '') + '">' + (w.sample ? 'Sample readings' : stale ? 'Station offline? Last reading ' + e(ago(d.observed)) : 'Updated ' + e(ago(d.observed))) + '</div>';
  }
  function refresh(el, w, ctx) {
    var box = el.classList && el.classList.contains('cws') ? el : el.querySelector('.cws');   // the screen passes the widget's own root element
    if (!box) return;
    var h = body(w, ctx); if (box._html !== h) { box._html = h; box.innerHTML = h; }
    load(w, ctx, function () { var h2 = body(w, ctx); if (box._html !== h2) { box._html = h2; box.innerHTML = h2; } });
  }

  VenueScroller.addon({
    id: 'cw-station',
    name: 'CW Weather station',
    version: '1.0.0',
    widgets: {
      cwStation: {
        label: 'CW Weather station',
        defaults: { w: 40, h: 22, size: 30, stationId: '', apiKey: '', title: '', unit: '°C', speed: 'km/h', uv: true, sample: false, color: '' },
        fields: [
          ['stationId', 'Weather station ID (from your Weather Underground station page)', 'text'],
          ['apiKey', 'API key (blank = use the data worker\'s key). Stored in this setup, so anyone who can open the screen maker or a backup can see it', 'password'],
          ['title', 'Heading (blank = the station\'s name)', 'text'],
          ['unit', 'Temperature unit', 'sel', ['°C', '°F']],
          ['speed', 'Wind speed unit', 'sel', ['km/h', 'mph']],
          ['uv', 'Show UV when the station has a sensor', 'chk'],
          ['sample', 'Use sample readings (for setting up)', 'chk'],
          ['size', 'Size (px)', 'num'],
          ['color', 'Colour', 'color']
        ],
        mount(el, w, ctx) { refresh(el, w, ctx); },
        tick(el, w, ctx) { refresh(el, w, ctx); },
        render(w, ctx, page) {
          return '<div class="cws" style="font-size:calc(var(--k) * ' + (+w.size || 30) + 'px);color:' + ctx.esc(w.color || page.ink) + '">' + body(w, ctx) + '</div>';
        }
      }
    },
    templates: {
      cwStation: { name: 'CW Weather station', make: function (W) { return [W('cwStation', 4, 3, 40, 22)]; } }
    },
    css: '.cws{height:100%;display:flex;flex-direction:column;justify-content:center;gap:.3em;font-weight:600}' +
      '.cws-head{font-size:.6em;letter-spacing:.1em;text-transform:uppercase;opacity:.8;font-weight:700}' +
      '.cws-temp{font-size:2.8em;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}.cws-temp span{font-size:.4em;opacity:.7;margin-left:.1em}' +
      '.cws-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(5.5em,1fr));gap:.35em}' +
      '.cws-tile{background:rgba(255,255,255,.08);border-radius:.4em;padding:.25em .4em;min-width:0}' +
      '.cws-lab{font-size:.5em;letter-spacing:.08em;text-transform:uppercase;opacity:.75;font-weight:700}' +
      '.cws-val{font-size:1.1em;font-weight:800;font-variant-numeric:tabular-nums}.cws-val span{font-size:.5em;opacity:.7;margin-left:.15em;font-weight:600}' +
      '.cws-foot{font-size:.5em;opacity:.65}.cws-stale{color:#ffb020;opacity:1}.cws-none{align-self:center;text-align:center;opacity:.6}'
  });
})();
