/* Carriageworks "Opening hours" add-on: shows whether the venue is open right now, using Sydney time.
   Load: https://tymondomanko.github.io/venue-scroller-cw/addons/hours.js
   Hours come from carriageworks.com.au/visit. If the now-next add-on is also loaded, tonight's events are listed under the hours. Edit the HOURS table below if they change. */
(function () {
  // [open, close] in 24h "HH:MM", Sunday = 0. Venue's own time zone (ctx.venue.tz) is used for "now".
  var HOURS = {
    venue: { 1: ['09:30', '16:00'], 2: ['09:30', '16:00'], 3: ['09:30', '17:30'], 4: ['09:30', '17:30'], 5: ['09:30', '21:30'], 6: ['09:30', '21:30'], 0: ['09:30', '17:00'] },
    cafe: { 1: ['09:30', '18:30'], 2: ['09:30', '18:30'], 3: ['09:30', '18:30'], 4: ['09:30', '18:30'], 5: ['08:30', '21:00'], 6: ['08:30', '21:00'], 0: ['08:30', '17:00'] },
    box: { 3: ['10:00', '17:00'], 4: ['10:00', '17:00'], 5: ['10:00', '17:00'], 6: ['10:00', '17:00'], 0: ['10:00', '17:00'] },
    market: { 6: ['08:00', '13:00'] }
  };
  var NAMES = { venue: 'Carriageworks', cafe: 'Loco + Co cafe', box: 'Box office', market: 'Farmers Market' };
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function m(t) { var p = t.split(':'); return +p[0] * 60 + +p[1]; }
  function clock(t) { var p = t.split(':'), h = +p[0], s = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return h + (p[1] === '00' ? '' : ':' + p[1]) + s; }
  // "now" as {day, min} in the venue time zone
  function now(tz) {
    var f = new Intl.DateTimeFormat('en-AU', { timeZone: tz || 'Australia/Sydney', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()), o = {};
    f.forEach(function (x) { o[x.type] = x.value; });
    return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday), min: +o.hour * 60 + +o.minute };
  }
  function status(table, n) {
    var t = table[n.day];
    if (t && n.min >= m(t[0]) && n.min < m(t[1])) return { open: true, text: 'Open until ' + clock(t[1]) };
    if (t && n.min < m(t[0])) return { open: false, text: 'Opens today ' + clock(t[0]) };
    for (var i = 1; i <= 7; i++) {
      var d = (n.day + i) % 7;
      if (table[d]) return { open: false, text: 'Opens ' + (i === 1 ? 'tomorrow' : DAYS[d]) + ' ' + clock(table[d][0]) };
    }
    return { open: false, text: 'Closed' };
  }

  VenueScroller.addon({
    id: 'cw-hours',
    name: 'CW opening hours',
    version: '1.0.0',
    widgets: {
      cwHours: {
        label: 'CW opening hours',
        defaults: { w: 40, h: 14, size: 44, showCafe: true, showBox: true, showMarket: true, showEvents: true, color: '' },
        fields: [
          ['showCafe', 'Show Loco + Co cafe', 'chk'],
          ['showBox', 'Show box office', 'chk'],
          ['showMarket', 'Show Farmers Market (Saturdays)', 'chk'],
          ['showEvents', 'Show today\'s events (needs the now-next add-on)', 'chk'],
          ['size', 'Size (px)', 'num'],
          ['color', 'Colour', 'color']
        ],
        render(w, ctx, page) {
          var n = now(ctx.venue && ctx.venue.tz), keys = ['venue'];
          if (w.showCafe) keys.push('cafe');
          if (w.showBox) keys.push('box');
          if (w.showMarket && n.day === 6) keys.push('market');
          var main = status(HOURS.venue, n), tdy = HOURS.venue[n.day], tz = ctx.venue && ctx.venue.tz;
          var hero = '<div class="cwh-hero ' + (main.open ? 'on' : 'off') + '"><div class="cwh-pill">' + (main.open ? 'Open now' : 'Closed now') + ' · Carriageworks</div><div class="cwh-big">' +
            ctx.esc(tdy ? clock(tdy[0]) + ' – ' + clock(tdy[1]) : 'Closed today') + '</div></div>';
          var rows = keys.slice(1).map(function (k) {
            var s = status(HOURS[k], n), t = HOURS[k][n.day];
            return '<div class="cwh-row"><span class="cwh-dot ' + (s.open ? 'on' : 'off') + '"></span><span class="cwh-name">' + ctx.esc(NAMES[k]) + '</span><span class="cwh-hrs">' +
              ctx.esc(t ? clock(t[0]) + ' – ' + clock(t[1]) : 'Closed today') + '</span></div>';
          }).join('');
          // today's events (from the now-next add-on's website feed), with start and end times
          var evRows = '';
          if (w.showEvents !== false && window.CWEvents && ctx.data('cwEvents')) {
            var ev = window.CWEvents.fromSite(ctx.data('cwEvents'), tz, false).timed, t0 = Date.now(), today = window.CWEvents.ymd(t0, tz);
            evRows = ev.filter(function (e) { return window.CWEvents.ymd(e.start, tz) === today; }).sort(function (a, b) { return a.start - b.start; }).slice(0, 6).map(function (e) {
              return '<div class="cwh-row ev"><span class="cwh-dot ev"></span><span class="cwh-name">' + ctx.esc(e.title) + '</span><span class="cwh-hrs">' +
                ctx.esc(ctx.fmtTime(new Date(e.start)) + ' – ' + ctx.fmtTime(new Date(e.end)) + (e.approx ? ' (approx.)' : '')) + '</span></div>';
            }).join('');
            if (evRows) evRows = '<div class="cwh-sub">Events today</div>' + evRows;
          }
          rows = (rows ? '<div class="cwh-list">' + rows : '<div class="cwh-list">') + evRows + '</div>';
          var late = '';
          return '<div class="cwh" data-fs="' + (+w.size || 44) + '" style="font-size:calc(var(--k) * ' + (+w.size || 44) + 'px);color:' + ctx.esc(w.color || page.ink) + '">' + hero + rows + late + '</div>';
        }
      }
    },
    templates: {
      cwHours: { name: 'CW opening hours', make: function (W) { return [W('cwHours', 4, 4, 40, 19)]; } }
    },
    css: '.cwh{display:flex;flex-direction:column;justify-content:center;gap:.7em;height:100%;font-weight:600}' +
      '.cwh-hero{border-radius:.5em;padding:.5em .8em;display:flex;flex-direction:column;gap:.15em;border-left:.18em solid}.cwh-hero.on{background:rgba(61,220,132,.16);border-color:#3ddc84}.cwh-hero.off{background:rgba(255,107,107,.16);border-color:#ff6b6b}' +
      '.cwh-pill{font-size:.5em;letter-spacing:.2em;text-transform:uppercase;font-weight:800;opacity:.9}.cwh-big{font-size:1.3em;font-weight:800;line-height:1.05}' +
      '.cwh-list{display:flex;flex-direction:column}.cwh-row{display:flex;align-items:center;gap:.55em;padding:.35em .2em;border-top:1px solid rgba(128,128,128,.3);font-size:.7em}.cwh-row:first-child{border-top:0}' +
      '.cwh-name{flex:1;font-weight:700}.cwh-hrs{opacity:.9;font-variant-numeric:tabular-nums}.cwh-sub{font-size:.5em;letter-spacing:.2em;text-transform:uppercase;font-weight:800;opacity:.8;margin-top:.7em}.cwh-dot.ev{background:#ffcf3d}.cwh-note{font-size:.55em;opacity:.85;font-weight:600;padding:0 .2em}' +
      '.cwh-dot{width:.5em;height:.5em;border-radius:50%;flex:none}.cwh-dot.on{background:#3ddc84}.cwh-dot.off{background:#ff6b6b}'
  });
})();
