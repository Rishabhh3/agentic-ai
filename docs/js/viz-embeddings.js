/* #embeddings: "Meaning map".
   About 20 sentences placed by hand-made 2D vectors (real models use hundreds of
   numbers). Pick a question to see its 3 nearest sentences by cosine similarity,
   worked out from these 2D vectors. All numbers are made up for teaching. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h, s = V.s;

  var GROUPS = {
    mem:   { name: 'Memory hardware',    color: '#ff8fa3', shape: 'circle' },
    cook:  { name: 'Cooking',            color: '#f3b38a', shape: 'square' },
    sport: { name: 'Sports',             color: '#b9a3d6', shape: 'triangle' },
    wx:    { name: 'Weather and travel', color: '#e9dcef', shape: 'diamond' }
  };

  var POINTS = [
    { t: 'CPU caches are made of fast SRAM', g: 'mem', v: [0.83, 0.18] },
    { t: 'HBM stacks DRAM dies right next to the GPU', g: 'mem', v: [0.85, 0.34] },
    { t: 'DRAM and SRAM are volatile', g: 'mem', v: [0.67, 0.57] },
    { t: 'Volatile memory loses its data when the power is off', g: 'mem', v: [0.51, 0.61] },
    { t: 'Flash memory keeps data without power', g: 'mem', v: [0.48, 0.76], answer: true },
    { t: 'SSDs store data on NAND flash chips', g: 'mem', v: [0.24, 0.74] },
    { t: 'Add salt to the pasta water', g: 'cook', v: [-0.22, 0.83] },
    { t: 'Simmer the sauce for ten minutes', g: 'cook', v: [-0.39, 0.68] },
    { t: 'Knead the dough until it is smooth', g: 'cook', v: [-0.68, 0.62] },
    { t: 'Whisk the eggs before frying them', g: 'cook', v: [-0.61, 0.35] },
    { t: 'Roast the vegetables in a hot oven', g: 'cook', v: [-0.81, 0.22] },
    { t: 'The striker scored in extra time', g: 'sport', v: [-0.85, -0.23] },
    { t: 'The goalkeeper saved a penalty', g: 'sport', v: [-0.67, -0.36] },
    { t: 'The team won the cricket final', g: 'sport', v: [-0.64, -0.64] },
    { t: 'She ran the marathon in under three hours', g: 'sport', v: [-0.38, -0.71] },
    { t: 'A tennis serve can pass 200 km/h', g: 'sport', v: [-0.22, -0.83] },
    { t: 'Heavy rain is expected tomorrow', g: 'wx', v: [0.29, -0.79] },
    { t: 'Snow closed the mountain pass', g: 'wx', v: [0.52, -0.74] },
    { t: 'The flight was delayed by fog', g: 'wx', v: [0.61, -0.48] },
    { t: 'Pack a warm jacket for the hills', g: 'wx', v: [0.81, -0.29] }
  ];

  var QUESTIONS = [
    { t: 'Why do GPUs need high-bandwidth memory?', v: [0.68, 0.23] },
    { t: 'How long should pasta cook?', v: [-0.26, 0.65] },
    { t: 'Who won the football match?', v: [-0.65, -0.26] },
    { t: 'Will it rain this weekend?', v: [0.31, -0.63] },
    { t: 'Which memory is NOT volatile?', v: [0.51, 0.48], trap: true }
  ];

  function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function cosine(a, b) { return dot(a, b) / (len(a) * len(b)); }
  function n2(x) { return V.fmt(x, 2); }
  function vecText(v) { return '(' + n2(v[0]) + ', ' + n2(v[1]) + ')'; }

  function ranked(q) {
    return POINTS.map(function (p, i) { return { i: i, c: cosine(q.v, p.v) }; })
      .sort(function (a, b) { return b.c - a.c; });
  }

  function shape(kind, x, y, r, fill) {
    var a = { class: 'shape', fill: fill };
    if (kind === 'square') {
      a.x = x - r * 0.9; a.y = y - r * 0.9; a.width = r * 1.8; a.height = r * 1.8; a.rx = 2;
      return s('rect', a);
    }
    if (kind === 'triangle') {
      a.points = [x, y - r * 1.15, x + r * 1.05, y + r * 0.8, x - r * 1.05, y + r * 0.8].join(' ');
      return s('polygon', a);
    }
    if (kind === 'diamond') {
      a.points = [x, y - r * 1.2, x + r * 1.2, y, x, y + r * 1.2, x - r * 1.2, y].join(' ');
      return s('polygon', a);
    }
    a.cx = x; a.cy = y; a.r = r;
    return s('circle', a);
  }

  V.register('embed-map', function (body, startWidth) {
    var current = 0;     // index into QUESTIONS
    var selected = -1;   // index into POINTS tapped by the user
    var width = startWidth;

    body.appendChild(h('p', { class: 'viz-lead', text:
      'Each shape is a sentence, placed by a made-up vector of just 2 numbers (real models use hundreds). ' +
      'Pick a question: it is placed on the same map, and the 3 sentences with the highest cosine similarity are linked to it.' }));

    var qLabelId = V.uid('em-ql');
    body.appendChild(h('span', { class: 'viz-label', id: qLabelId, text: 'Question' }));
    var chips = h('div', { class: 'viz-row', role: 'group', 'aria-labelledby': qLabelId });
    var chipEls = QUESTIONS.map(function (q, i) {
      var b = h('button', { type: 'button', class: 'viz-btn', 'aria-pressed': 'false',
        onclick: function () { current = i; selected = -1; render(true); } },
        [q.t, q.trap ? h('span', { class: 'mini', text: 'trap' }) : null]);
      chips.appendChild(b);
      return b;
    });
    body.appendChild(chips);

    var plot = h('div', { class: 'em-plot' });
    body.appendChild(plot);

    var legend = h('ul', { class: 'em-legend', 'aria-label': 'Legend' });
    Object.keys(GROUPS).forEach(function (k) {
      var g = GROUPS[k];
      legend.appendChild(h('li', null, [
        s('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' }, [shape(g.shape, 7, 7, 5, g.color)]),
        g.name
      ]));
    });
    legend.appendChild(h('li', null, [
      s('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' },
        [s('circle', { cx: 7, cy: 7, r: 5, class: 'em-q' })]),
      'Your question'
    ]));
    body.appendChild(legend);

    var tap = h('p', { class: 'em-tap', 'aria-live': 'polite', text: 'Tap or click any shape to see its sentence.' });
    body.appendChild(tap);

    var results = h('div', { 'aria-live': 'polite' });
    body.appendChild(results);

    var all = h('details', null, [h('summary', { text: 'All 20 sentences and their vectors' })]);
    var allList = h('ol', { class: 'em-all' });
    POINTS.forEach(function (p) {
      allList.appendChild(h('li', null, [p.t + ' ', h('code', { text: vecText(p.v) })]));
    });
    all.appendChild(allList);
    body.appendChild(all);

    function drawPlot(animate) {
      var W = Math.max(240, Math.round(width));
      var H = Math.round(Math.max(280, Math.min(440, W * 0.78)));
      var R = Math.min(W, H) / 2 - 24;
      var cx = W / 2, cy = H / 2;
      var X = function (v) { return cx + v[0] * R; };
      var Y = function (v) { return cy - v[1] * R; };
      var q = QUESTIONS[current];
      var top = ranked(q).slice(0, 3);
      var topIdx = top.map(function (r) { return r.i; });
      var small = W < 420;

      var svg = s('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img',
        class: animate && !V.reducedMotion() ? 'em-anim' : null,
        'aria-label': 'Scatter plot of ' + POINTS.length + ' sentences in four topic groups. The question "' +
          q.t + '" sits closest to: ' + top.map(function (r) { return POINTS[r.i].t; }).join('; ') + '.' });

      svg.appendChild(s('line', { class: 'em-axis', x1: 0, y1: cy, x2: W, y2: cy }));
      svg.appendChild(s('line', { class: 'em-axis', x1: cx, y1: 0, x2: cx, y2: H }));
      svg.appendChild(s('circle', { class: 'em-ring', cx: cx, cy: cy, r: R }));
      svg.appendChild(s('text', { class: 'em-axl', x: W - 6, y: cy - 6, 'text-anchor': 'end', text: 'number 1' }));
      svg.appendChild(s('text', { class: 'em-axl', x: cx + 6, y: 14, text: 'number 2' }));
      svg.appendChild(s('text', { class: 'em-axl', x: cx + 5, y: cy + 15, text: '(0, 0)' }));

      // Dashed ray from the origin: cosine similarity is about direction from here.
      svg.appendChild(s('line', { class: 'em-ray', x1: cx, y1: cy, x2: X(q.v), y2: Y(q.v) }));

      top.forEach(function (r, k) {
        var p = POINTS[r.i];
        svg.appendChild(s('path', { class: 'em-link l' + (k + 1), pathLength: 1,
          'stroke-opacity': 1 - k * 0.22,
          d: 'M' + X(q.v) + ' ' + Y(q.v) + 'L' + X(p.v) + ' ' + Y(p.v) }));
      });

      var pr = small ? 5.5 : 6.5;
      POINTS.forEach(function (p, i) {
        var g = GROUPS[p.g];
        var cls = 'em-pt' + (topIdx.indexOf(i) < 0 ? ' dim' : '') + (i === selected ? ' sel' : '');
        var node = s('g', { class: cls }, [
          s('circle', { class: 'hit', cx: X(p.v), cy: Y(p.v), r: 14 }),
          shape(g.shape, X(p.v), Y(p.v), pr, g.color),
          s('title', { text: p.t })
        ]);
        node.addEventListener('click', function () { selected = i; render(false); });
        svg.appendChild(node);
      });

      // Number badges for the 3 nearest, nudged outward so they don't cover the shape.
      top.forEach(function (r, k) {
        var p = POINTS[r.i];
        var d = len(p.v) || 1;
        var bx = X(p.v) + (p.v[0] / d) * 15, by = Y(p.v) - (p.v[1] / d) * 15;
        svg.appendChild(s('circle', { class: 'em-badge', cx: bx, cy: by, r: 9 }));
        svg.appendChild(s('text', { class: 'em-num', x: bx, y: by + 4, 'text-anchor': 'middle', text: String(k + 1) }));
      });

      svg.appendChild(s('circle', { class: 'em-q', cx: X(q.v), cy: Y(q.v), r: 10 }));
      svg.appendChild(s('text', { class: 'em-qt', x: X(q.v), y: Y(q.v) + 4.5, 'text-anchor': 'middle', text: 'Q' }));

      plot.textContent = '';
      plot.appendChild(svg);
    }

    function drawResults() {
      var q = QUESTIONS[current];
      var order = ranked(q);
      var top = order.slice(0, 3);
      results.textContent = '';
      results.appendChild(h('p', { class: 'em-qv' }, [
        'Question vector ', h('code', { text: vecText(q.v) })
      ]));
      results.appendChild(h('p', { class: 'em-qv', text:
        'Cosine similarity = (a₁×b₁ + a₂×b₂) ÷ (length of a × length of b). ' +
        '1 means exactly the same direction from (0, 0).' }));
      var ol = h('ol', { class: 'em-res', 'aria-label': '3 nearest sentences' });
      top.forEach(function (r, k) {
        var p = POINTS[r.i];
        var flag = null;
        if (q.trap && k === 0) flag = h('span', { class: 'flag', text: 'says the opposite' });
        else if (q.trap && p.answer) flag = h('span', { class: 'flag ok', text: 'the real answer' });
        ol.appendChild(h('li', null, [
          h('span', { class: 'rk', 'aria-hidden': 'true', text: String(k + 1) }),
          h('div', null, [
            h('span', { class: 'txt', text: p.t }),
            h('span', { class: 'grp', text: GROUPS[p.g].name }),
            flag,
            h('div', { class: 'math' }, [
              'cos = (' + n2(q.v[0]) + '×' + n2(p.v[0]) + ' + ' + n2(q.v[1]) + '×' + n2(p.v[1]) + ') ÷ (' +
                n2(len(q.v)) + ' × ' + n2(len(p.v)) + ') = ',
              h('b', { text: V.fmt(r.c, 3) })
            ])
          ])
        ]));
      });
      results.appendChild(ol);

      if (q.trap) {
        var ansRank = 0;
        order.forEach(function (r, k) { if (POINTS[r.i].answer) ansRank = k + 1; });
        var nth = ['', '1st', '2nd', '3rd', '4th', '5th'][ansRank] || (ansRank + 'th');
        var note = h('div', { class: 'em-trap' });
        note.appendChild(h('strong', { text: 'The trap: ' }));
        note.appendChild(document.createTextNode(
          'the closest sentence says the opposite of what was asked. Its vector is about "memory" and "volatile", and the ' +
          'word "NOT" hardly moves it. The sentence that actually answers comes ' + nth + '. A '));
        note.appendChild(h('a', { href: '#reranking', text: 'reranker' }));
        note.appendChild(document.createTextNode(' reads the question and each sentence together, so it can catch this.'));
        results.appendChild(note);
      }
    }

    function drawTap() {
      if (selected < 0) {
        tap.textContent = 'Tap or click any shape to see its sentence.';
        return;
      }
      var p = POINTS[selected];
      tap.textContent = '';
      tap.appendChild(h('b', { text: '“' + p.t + '”' }));
      tap.appendChild(document.createTextNode(' · ' + GROUPS[p.g].name + ' · vector ' + vecText(p.v) +
        ' · cosine to the question: ' + V.fmt(cosine(QUESTIONS[current].v, p.v), 3)));
    }

    function render(animate) {
      chipEls.forEach(function (b, i) { b.setAttribute('aria-pressed', i === current ? 'true' : 'false'); });
      drawPlot(animate);
      drawResults();
      drawTap();
    }

    render(true);

    return {
      resize: function (w) { width = w; drawPlot(false); }
    };
  });
})();
