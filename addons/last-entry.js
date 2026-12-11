/* Carriageworks "Last entry countdown" add-on: counts down to the next last entry or show start,
   e.g. "David Hockney last entry in 45 min" or "Wake in Fright starts in 20 min".
   Load: https://tymondomanko.github.io/venue-scroller-cw/addons/last-entry.js
   It reads the Carriageworks website events the "CW now and next" add-on fetches through the shared data worker
   (/cw/events), so load now-next.js too (or all.js, which has everything).
   Extra items can be typed in the widget settings, one per line:   YYYY-MM-DD HH:MM | Title | last entry   (or "starts")
   e.g.   2026-12-12 15:30 | Prehistoric Planet | last entry
   Times are in the venue's time zone. */
(function () {
  var DAY = 864e5;
  // Intl formatters are slow to build and these helpers run for every event (the take-over check runs 5 times a second), so keep one per time zone
  var fmts = {};
  function fmt(kind, tz, opts, loc) { var k = kind + '|' + (tz || ''); return fmts[k] || (fmts[k] = new Intl.DateTimeFormat(loc, opts)); }
  var MODES = ['Starts and last entries', 'Last entries only', 'Starts only'];

  // epoch ms for a wall-clock time in a time zone
  function wall(d, h, mi, tz) {
    var guess = Date.UTC(d[0], d[1] - 1, d[2], h, mi);
    var f = fmt('wall', tz, { timeZone: tz || 'Australia/Sydney', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }, 'en-US').formatToParts(new Date(guess)), o = {};
    f.forEach(function (x) { o[x.type] = x.value; });
    return guess - (Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute) - guess);
  }
  function ymd(ms, tz) { return fmt('ymd', tz, { timeZone: tz || 'Australia/Sydney' }, 'en-CA').format(new Date(ms)); }
  function hm(t) { var p = String(t).split(':'); return [+p[0], +p[1] || 0]; }
  function dparts(s) { var p = s.split('-'); return [+p[0], +p[1], +p[2]]; }
  function clock(ms, tz) {
    var s = new Date(ms).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: tz || 'Australia/Sydney' });
    return s.replace(/:00(?=\s?[ap])/i, '').replace(/\s?([ap])\.?m\.?/i, function (m, a) { return a.toLowerCase() + 'm'; });
  }
  // "45 min", "1 h 10 min", "now"
  function span(ms) {
    var m = Math.ceil(ms / 6e4);
    if (m <= 0) return 'now';
    if (m < 60) return m + ' min';
    var h = Math.floor(m / 60), r = m % 60;
    return h + ' h' + (r ? ' ' + r + ' min' : '');
  }

  // typed-in extras: "YYYY-MM-DD HH:MM | Title | last entry|starts"
  function parseExtra(text, tz) {
    return String(text || '').split('\n').map(function (l) {
      var p = l.split('|').map(function (s) { return s.trim(); });
      var m = /^(\d{4})-(\d\d)-(\d\d)\s+(\d\d):(\d\d)$/.exec(p[0] || '');
      if (!m || !p[1]) return null;
      return { at: wall([+m[1], +m[2], +m[3]], +m[4], +m[5], tz), kind: /start/i.test(p[2] || '') ? 'start' : 'last', title: p[1], place: '' };
    }).filter(Boolean);
  }

  // website events -> [{at, kind: 'last' | 'start', title, place}] for today and tomorrow
  function fromSite(data, tz) {
    var out = [], days = [ymd(Date.now(), tz), ymd(Date.now() + DAY, tz)];
    ((data && data.events) || []).forEach(function (e) {
      function add(date, time, kind) {
        if (!time) return;
        var a = hm(time);
        out.push({ at: wall(dparts(date), a[0], a[1], tz), kind: kind, title: e.title, place: e.room || '' });
      }
      if (e.hours && e.hours.length) {
        e.hours.forEach(function (h) { if (!h.closed && days.indexOf(h.date) >= 0 && h.lastEntry) add(h.date, h.lastEntry, 'last'); });
      } else if (e.sessions && e.sessions.length) {
        e.sessions.forEach(function (s) { if (days.indexOf(s.date) >= 0) (s.times || []).forEach(function (t) { add(s.date, t.start, 'start'); }); });
      } else if (e.weekly !== undefined && e.times && e.times.length) {
        days.forEach(function (day) { if (new Date(day + 'T00:00:00Z').getUTCDay() === e.weekly) e.times.forEach(function (t) { add(day, t.start, 'start'); }); });
      }
    });
    return out;
  }

  // the upcoming items the widget will show, soonest first
  function upcoming(w, ctx) {
    var tz = ctx.venue && ctx.venue.tz, t = Date.now(), mode = w.mode || MODES[0];
    var all = parseExtra(w.extra, tz);
    if (w.site !== false) all = all.concat(fromSite(ctx.data('cwEvents'), tz));
    var ahead = Math.max(1, +w.ahead || 120) * 6e4, only = String(w.only || '').toLowerCase().split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var seen = {};
    return all.filter(function (i) {
      if (mode === MODES[1] && i.kind !== 'last') return false;
      if (mode === MODES[2] && i.kind !== 'start') return false;
      if (i.at <= t || i.at - t > ahead) return false;
      if (only.length && !only.some(function (s) { return i.title.toLowerCase().indexOf(s) >= 0; })) return false;
      var k = i.kind + '|' + i.title + '|' + i.at;   // drop exact duplicates
      return seen[k] ? false : (seen[k] = true);
    }).sort(function (a, b) { return a.at - b.at; }).slice(0, Math.max(1, Math.min(8, +w.count || 3)));
  }

  function body(w, ctx) {
    var tz = ctx.venue && ctx.venue.tz, t = Date.now(), list = upcoming(w, ctx), d = ctx.data('cwEvents');
    if (!list.length) {
      var msg = w.empty === undefined ? 'Nothing starting or closing soon' : w.empty;
      var err = w.site !== false && d && d.error ? '<div class="cwle-sub cwle-dim">Website events unavailable: ' + ctx.esc(d.error) + '</div>' : '';
      return (msg ? '<div class="cwle-none">' + ctx.esc(msg) + '</div>' : '') + err;
    }
    return list.map(function (i, n) {
      var verb = i.kind === 'last' ? 'last entry in' : 'starts in';
      var sub = (i.kind === 'last' ? 'Last entry ' : 'Starts ') + clock(i.at, tz) + (i.place ? ' · ' + i.place : '');
      return '<div class="cwle-row' + (n === 0 ? ' cwle-first' : '') + ' cwle-' + i.kind + '"><div class="cwle-main"><div class="cwle-title">' + ctx.esc(i.title) + '</div>' +
        '<div class="cwle-sub">' + ctx.esc(sub) + '</div></div><div class="cwle-eta"><div class="cwle-verb">' + verb + '</div><div class="cwle-time">' + ctx.esc(span(i.at - t)) + '</div></div></div>';
    }).join('');
  }

  VenueScroller.addon({
    id: 'cw-last-entry',
    name: 'CW last entry countdown',
    version: '1.0.0',
    widgets: {
      cwLastEntry: {
        label: 'CW last entry countdown',
        uses: ['cwEvents'],   // data comes from the now-next add-on's /cw/events fetch
        defaults: { w: 44, h: 12, size: 40, mode: MODES[0], ahead: 120, takeover: 0, takeStyle: 'Full screen', count: 3, site: true, only: '', extra: '', empty: 'Nothing starting or closing soon', color: '' },
        fields: [
          ['mode', 'Show', 'sel', MODES],
          ['ahead', 'Count down for items up to this many minutes ahead', 'num'],
          ['takeover', 'Take over the screen when this many minutes are left (0 = off)', 'num'],
          ['takeStyle', 'During the take-over show it as', 'sel', ['Full screen', 'Picture-in-picture', 'Ticker']],
          ['count', 'How many to show (up to 8)', 'num'],
          ['only', 'Only these titles (words separated by commas, blank = all)', 'text'],
          ['site', 'Include events from the Carriageworks website', 'chk'],
          ['extra', 'Extra items (date time | title | last entry or starts)', 'area'],
          ['empty', 'Text when nothing is coming up (blank = show nothing)', 'text'],
          ['size', 'Size (px)', 'num'],
          ['color', 'Colour', 'color']
        ],
        // hold this page on screen once any item is within `takeover` minutes of its time
        takeover(w, ctx) {
          var m = +w.takeover;
          return m > 0 && upcoming(Object.assign({}, w, { ahead: m, count: 8 }), ctx).length > 0;
        },
        // one line of text for the ticker style
        brief(w, ctx) {
          var t = Date.now(), m = +w.takeover || +w.ahead || 120;
          return upcoming(Object.assign({}, w, { ahead: m, count: 8 }), ctx).map(function (i) {
            return i.title + (i.kind === 'last' ? ' last entry in ' : ' starts in ') + span(i.at - t);
          }).join('   ·   ');
        },
        // keep the countdown live: rebuild the list each second, but only touch the page when the text changed
        tick(el, w, ctx) {
          var box = el.querySelector('.cwle-body');
          if (!box) return;
          var html = body(w, ctx);
          if (box._html !== html) { box._html = html; box.innerHTML = html; }
        },
        render(w, ctx, page) {
          var html = body(w, ctx);
          return '<div class="cwle" style="font-size:calc(var(--k) * ' + (+w.size || 40) + 'px);color:' + ctx.esc(w.color || page.ink) + '"><div class="cwle-body">' + html + '</div></div>';
        }
      }
    },
    templates: {
      cwLastEntry: { name: 'CW last entry countdown', make: function (W) { return [W('cwLastEntry', 2, 4, 44, 12)]; } }
    },
    css: '.cwle{height:100%;display:flex;flex-direction:column;justify-content:center;font-weight:600}.cwle-body{display:flex;flex-direction:column;gap:.4em}' +
      '.cwle-row{display:flex;align-items:center;gap:.8em;background:rgba(255,255,255,.08);border-left:.18em solid #ffcf3d;border-radius:.4em;padding:.4em .8em}.cwle-row.cwle-last{border-color:#ff9d3d}.cwle-row.cwle-start{border-color:#3ddc84}' +
      '.cwle-main{flex:1;min-width:0}.cwle-title{font-weight:800;line-height:1.1}.cwle-sub{font-size:.55em;opacity:.8}.cwle-dim{opacity:.5}' +
      '.cwle-eta{text-align:right;flex:none}.cwle-verb{font-size:.5em;letter-spacing:.12em;text-transform:uppercase;opacity:.75;font-weight:700}.cwle-time{font-weight:800;line-height:1.05;font-variant-numeric:tabular-nums}' +
      '.cwle-first{padding:.6em .9em}.cwle-first .cwle-title{font-size:1.2em}.cwle-first .cwle-time{font-size:1.5em}' +
      '.cwle-row:not(.cwle-first){font-size:.75em}.cwle-none{opacity:.6;text-align:center}'
  });
})();
