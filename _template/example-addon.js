/* Template add-on for Carriageworks. Copy this file, rename it, and change the id, name and widget.
   This file is a starting point and is NOT published (the _template folder isn't served). To make a real add-on,
   copy it to addons/<name>.js; it then joins addons/all.js automatically.
   Guide to the add-on format: https://github.com/TymonDomanko/venue-scroller/blob/main/ADDONS.md */
VenueScroller.addon({
  id: 'cw-template',          // unique; never change it once a screen uses it
  name: 'CW template',
  version: '1.0.0',
  widgets: {
    cwNotice: {
      label: 'CW notice',
      defaults: { w: 40, h: 6, text: 'Welcome to {name}', size: 72, align: 'center', color: '' },
      fields: [
        ['text', 'Text', 'area'],
        ['size', 'Size (px)', 'num'],
        ['align', 'Align', 'sel', ['left', 'center', 'right']],
        ['color', 'Colour', 'color']
      ],
      // return HTML. Escape everything from settings with ctx.esc. data-fs shrinks text to fit its box.
      render(w, ctx, page) {
        return '<div class="cw-notice" data-fs="' + (+w.size || 48) + '" style="font-size:calc(var(--k) * ' + (+w.size || 48) +
          'px);text-align:' + ctx.esc(w.align) + ';color:' + ctx.esc(w.color || page.ink) + '">' +
          ctx.esc(ctx.fill(w.text || '')).replace(/\n/g, '<br>') + '</div>';
      }
    }
  },
  css: '.cw-notice{display:flex;align-items:center;justify-content:center;font-weight:800;line-height:1.1}'
});
