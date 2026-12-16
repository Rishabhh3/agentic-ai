/* #vector-db (a): "Distance measures".
   Two arrows from the origin that you can drag (mouse, touch or arrow keys).
   Cosine similarity, dot product and Euclidean distance update live. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h, s = V.s;

  var RANGE = 1.5;   // the plot shows -1.5 .. 1.5 on both axes
  var SNAP = 0.05;
  var COL = { a: '#ff8fa3', b: '#b9a3d6' };
  var PRESETS = [
    { label: 'Same direction, different lengths', a: [0.4, 0.3], b: [1.2, 0.9] },
    { label: 'At right angles', a: [1.0, 0.4], b: [-0.4, 1.0] },
    { label: 'Opposite', a: [0.9, 0.5], b: [-0.9, -0.5] },
    { label: 'Both length 1', a: [0.87, 0.5], b: [0.26, 0.97] }
  ];

  function f2(x) { return V.fmt(x, 2); }
  function len(v) { return Math.sqrt(v[0] * v[0] + v[1] * v[1]); }
  function clamp(x) { return Math.max(-RANGE, Math.min(RANGE, x)); }
  function snap(x) { return Math.round(x / SNAP) * SNAP; }
  function paren(x) { return x < 0 ? '(' + f2(x) + ')' : f2(x); }

  V.register('distance', function (body, startWidth) {
    var vec = { a: [1.0, 0.4], b: [0.5, 1.1] };
    var width = startWidth;
    var els = null;

    body.appendChild(h('p', { class: 'viz-lead', text:
      'Drag the tips of arrows A and B (or tab to a tip and use the arrow keys). ' +
      'Each arrow is a made-up 2-number vector. Watch how the three measures react differently.' }));

    var presetRow = h('div', { class: 'viz-row', role: 'group', 'aria-label': 'Examples' });
    PRESETS.forEach(function (p) {
      presetRow.appendChild(h('button', { type: 'button', class: 'viz-btn', text: p.label,
        onclick: function () { vec.a = p.a.slice(); vec.b = p.b.slice(); update(); } }));
    });
    body.appendChild(presetRow);

    var plot = h('div', { class: 'dv-plot' });
    var out = h('div', { class: 'dv-out' });
    body.appendChild(h('div', { class: 'dv-grid' }, [plot, out]));

    function readout(title) {
      var big = h('span', { class: 'big' });
      var f = h('p', { class: 'f' });
      var p = h('p', { class: 'p' });
      out.appendChild(h('div', { class: 'dv-m' }, [h('div', { class: 'hd' }, [h('h5', { text: title }), big]), f, p]));
      return { big: big, f: f, p: p };
    }
    var rCos = readout('Cosine similarity');
    var rDot = readout('Dot product');
    var rL2 = readout('Euclidean distance');
    var insight = h('p', { class: 'dv-insight', 'aria-live': 'polite' });
    out.appendChild(insight);

    function build() {
      var S = Math.round(Math.min(width, 380));
      var c = S / 2, k = (S / 2 - 14) / RANGE;
      var svg = s('svg', { width: S, height: S, viewBox: '0 0 ' + S + ' ' + S, class: 'dv-svg',
        role: 'group', 'aria-label': 'Two arrows from the origin' });
      for (var g = -1.5; g <= 1.5001; g += 0.5) {
        var p = c + g * k;
        var cls = Math.abs(g) < 1e-9 ? 'dv-axis' : 'dv-grid-l';
        svg.appendChild(s('line', { class: cls, x1: p, y1: 0, x2: p, y2: S }));
        svg.appendChild(s('line', { class: cls, x1: 0, y1: p, x2: S, y2: p }));
      }
      svg.appendChild(s('circle', { class: 'dv-unit', cx: c, cy: c, r: k }));
      svg.appendChild(s('text', { class: 'dv-tick', x: c + k + 3, y: c + 13, text: '1' }));
      svg.appendChild(s('text', { class: 'dv-tick', x: c + 4, y: c - k - 4, text: '1' }));

      var arc = s('path', { class: 'dv-arc' });
      var gap = s('line', { class: 'dv-gap' });
      var gapLabel = s('text', { class: 'dv-gapl' });
      svg.appendChild(arc);
      svg.appendChild(gap);
      svg.appendChild(gapLabel);

      var parts = {};
      ['a', 'b'].forEach(function (key) {
        var line = s('line', { class: 'dv-vec', stroke: COL[key] });
        var head = s('polygon', { fill: COL[key] });
        var label = s('text', { class: 'dv-lab', fill: COL[key], text: key.toUpperCase() });
        var handle = s('g', { class: 'dv-h', tabindex: '0', role: 'button' }, [
          s('circle', { class: 'hit', r: 22 }),
          s('circle', { class: 'ring', r: 14 }),
          s('circle', { class: 'dot', r: 8, fill: COL[key] })
        ]);
        svg.appendChild(line);
        svg.appendChild(head);
        svg.appendChild(label);
        svg.appendChild(handle);
        parts[key] = { line: line, head: head, label: label, handle: handle };

        V.drag(handle, svg, function (x, y) {
          vec[key] = [snap(clamp((x - c) / k)), snap(clamp((c - y) / k))];
          update();
        });
        V.arrowKeys(handle, function (dx, dy) {
          vec[key] = [snap(clamp(vec[key][0] + dx * SNAP)), snap(clamp(vec[key][1] + dy * SNAP))];
          update();
        });
      });

      plot.textContent = '';
      plot.appendChild(svg);
      els = { c: c, k: k, arc: arc, gap: gap, gapLabel: gapLabel, parts: parts };
    }

    function update() {
      var c = els.c, k = els.k;
      var A = vec.a, B = vec.b;
      ['a', 'b'].forEach(function (key) {
        var v = vec[key], P = els.parts[key];
        var x = c + v[0] * k, y = c - v[1] * k;
        var L = Math.hypot(x - c, y - c);
        P.line.setAttribute('x1', c); P.line.setAttribute('y1', c);
        P.line.setAttribute('x2', x); P.line.setAttribute('y2', y);
        if (L > 12) {
          var ux = (x - c) / L, uy = (y - c) / L;
          var bx = x - ux * 13, by = y - uy * 13;
          P.head.setAttribute('points', [x, y, bx - uy * 6, by + ux * 6, bx + uy * 6, by - ux * 6].join(' '));
          P.label.setAttribute('x', x + ux * 18 - 4);
          P.label.setAttribute('y', y + uy * 18 + 5);
        } else {
          P.head.setAttribute('points', '');
          P.label.setAttribute('x', x + 12);
          P.label.setAttribute('y', y - 10);
        }
        P.handle.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
        P.handle.setAttribute('aria-label', 'Tip of arrow ' + key.toUpperCase() + ' at (' + f2(v[0]) + ', ' + f2(v[1]) +
          '). Drag it, or use the arrow keys to move it.');
      });

      var la = len(A), lb = len(B);
      var dot = A[0] * B[0] + A[1] * B[1];
      var l2 = Math.hypot(A[0] - B[0], A[1] - B[1]);
      var hasDir = la > 1e-9 && lb > 1e-9;
      var cos = hasDir ? dot / (la * lb) : null;

      // Angle arc between the arrows
      if (hasDir) {
        var a1 = Math.atan2(A[1], A[0]), a2 = Math.atan2(B[1], B[0]);
        var r = 26;
        var diff = a2 - a1;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        var sweep = diff > 0 ? 0 : 1; // SVG y points down
        els.arc.setAttribute('d', 'M' + (c + r * Math.cos(a1)) + ' ' + (c - r * Math.sin(a1)) +
          'A' + r + ' ' + r + ' 0 0 ' + sweep + ' ' + (c + r * Math.cos(a1 + diff)) + ' ' + (c - r * Math.sin(a1 + diff)));
      } else {
        els.arc.setAttribute('d', '');
      }
      // Straight-line gap between the tips
      var ax = c + A[0] * k, ay = c - A[1] * k, bx = c + B[0] * k, by = c - B[1] * k;
      els.gap.setAttribute('x1', ax); els.gap.setAttribute('y1', ay);
      els.gap.setAttribute('x2', bx); els.gap.setAttribute('y2', by);
      els.gapLabel.setAttribute('x', (ax + bx) / 2 + 6);
      els.gapLabel.setAttribute('y', (ay + by) / 2 - 6);
      els.gapLabel.textContent = l2 > 0.15 ? f2(l2) : '';

      // Readouts
      var num = paren(A[0]) + '×' + paren(B[0]) + ' + ' + paren(A[1]) + '×' + paren(B[1]);
      if (cos === null) {
        rCos.big.textContent = '—';
        rCos.f.textContent = 'An arrow of length 0 has no direction, so cosine can’t be worked out.';
        rCos.p.textContent = '';
      } else {
        var deg = Math.round(Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI);
        rCos.big.textContent = f2(cos);
        rCos.f.textContent = '(' + num + ') ÷ (' + f2(la) + ' × ' + f2(lb) + ') = ' + f2(cos);
        rCos.p.textContent = 'Angle between them: ' + deg + '°. Only direction counts, not length.';
      }
      rDot.big.textContent = f2(dot);
      rDot.f.textContent = num + ' = ' + f2(dot);
      rDot.p.textContent = 'Lengths A ' + f2(la) + ', B ' + f2(lb) + '. Longer arrows give bigger numbers.';
      rL2.big.textContent = f2(l2);
      rL2.f.textContent = '√((' + f2(A[0]) + ' − ' + paren(B[0]) + ')² + (' + f2(A[1]) + ' − ' + paren(B[1]) + ')²) = ' + f2(l2);
      rL2.p.textContent = 'The dashed line between the tips. Smaller means closer.';

      var msg;
      if (cos === null) msg = 'Move the arrow away from (0, 0) to give it a direction.';
      else if (Math.abs(la - 1) < 0.02 && Math.abs(lb - 1) < 0.02) msg = 'Both arrows have length 1 (normalised), so the dot product equals the cosine similarity. Many embedding models normalise their vectors for exactly this reason.';
      else if (cos > 0.995) msg = 'Same direction, so cosine is 1, yet the Euclidean distance is ' + f2(l2) + '. Cosine ignores length; Euclidean doesn’t.';
      else if (cos < -0.995) msg = 'Opposite directions: cosine is −1, the lowest it can go.';
      else if (Math.abs(cos) < 0.02) msg = 'At right angles: cosine and dot product are both 0, meaning “unrelated”.';
      else msg = 'Try the examples above to see where the three measures disagree.';
      insight.textContent = msg;
    }

    build();
    update();
    return {
      resize: function (w) { width = w; build(); update(); }
    };
  });
})();
