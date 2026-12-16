/* #graphrag: "Knowledge graph".
   15 made-up entities in 3 communities, with a fixed hand-placed layout.
   Local search: one entity and its neighbours. Global search: each community
   summary gives a partial answer, and one final call combines them. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h, s = V.s;

  var COMMUNITIES = [
    { name: 'Memory hardware', color: '#ff8fa3',
      summary: 'The H3 paper pairs fast, DRAM-based HBM with dense, flash-based HBF. Flash also sits behind SSDs.' },
    { name: 'LLM inference', color: '#b9a3d6',
      summary: 'GPUs run inference by reading the model weights and keeping a KV cache that grows with the context length.' },
    { name: 'Retrieval', color: '#f3b38a',
      summary: 'Vector databases store embeddings and search them with graph indexes like HNSW, or DiskANN when the index lives on SSD.' }
  ];
  // x, y in 0..1 (y down). c = community.
  var NODES = [
    { id: 'h3', label: 'H3 paper', c: 0, x: 0.34, y: 0.06 },
    { id: 'dram', label: 'DRAM', c: 0, x: 0.62, y: 0.06 },
    { id: 'hbf', label: 'HBF', c: 0, x: 0.17, y: 0.27 },
    { id: 'hbm', label: 'HBM', c: 0, x: 0.48, y: 0.27 },
    { id: 'flash', label: 'Flash', c: 0, x: 0.08, y: 0.5 },
    { id: 'ssd', label: 'SSD', c: 0, x: 0.2, y: 0.69 },
    { id: 'inf', label: 'Inference', c: 1, x: 0.88, y: 0.1 },
    { id: 'gpu', label: 'GPU', c: 1, x: 0.82, y: 0.33 },
    { id: 'kv', label: 'KV cache', c: 1, x: 0.72, y: 0.45 },
    { id: 'ctx', label: 'Context length', c: 1, x: 0.86, y: 0.6 },
    { id: 'mw', label: 'Model weights', c: 1, x: 0.5, y: 0.62 },
    { id: 'disk', label: 'DiskANN', c: 2, x: 0.33, y: 0.86 },
    { id: 'hnsw', label: 'HNSW', c: 2, x: 0.55, y: 0.92 },
    { id: 'vdb', label: 'Vector DB', c: 2, x: 0.7, y: 0.78 },
    { id: 'emb', label: 'Embeddings', c: 2, x: 0.88, y: 0.9 }
  ];
  var EDGES = [
    ['h3', 'hbm', 'combines'], ['h3', 'hbf', 'combines'], ['hbm', 'dram', 'built from'], ['hbf', 'flash', 'built from'],
    ['ssd', 'flash', 'uses'], ['hbm', 'gpu', 'feeds'], ['hbf', 'mw', 'stores'], ['kv', 'hbm', 'kept in'],
    ['kv', 'ctx', 'grows with'], ['gpu', 'inf', 'runs'], ['inf', 'mw', 'reads'], ['inf', 'kv', 'uses'],
    ['vdb', 'hnsw', 'indexes with'], ['vdb', 'emb', 'stores'], ['disk', 'ssd', 'keeps index on'], ['disk', 'hnsw', 'alternative to']
  ];
  var BY_ID = {};
  NODES.forEach(function (n) { BY_ID[n.id] = n; });

  function neighbours(id) {
    var out = [];
    EDGES.forEach(function (e) {
      if (e[0] === id) out.push({ id: e[1], text: BY_ID[id].label + ' — ' + e[2] + ' → ' + BY_ID[e[1]].label });
      else if (e[1] === id) out.push({ id: e[0], text: BY_ID[e[0]].label + ' — ' + e[2] + ' → ' + BY_ID[id].label });
    });
    return out;
  }

  V.register('graph', function (body, startWidth) {
    var width = startWidth;
    var mode = 'local';
    var focus = 'hbf';
    var selId = V.uid('kg-sel');

    body.appendChild(h('p', { class: 'viz-lead', text:
      'A small knowledge graph an LLM might extract from a few papers. Colours show the communities it was grouped into. ' +
      'Switch between the two ways of searching it.' }));

    var modeRow = h('div', { class: 'viz-row', role: 'group', 'aria-label': 'Search type' });
    var modeBtns = [['local', 'Local search'], ['global', 'Global search']].map(function (m) {
      var b = h('button', { type: 'button', class: 'viz-btn', 'aria-pressed': 'false', text: m[1],
        onclick: function () { mode = m[0]; render(); } });
      modeRow.appendChild(b);
      return b;
    });
    body.appendChild(modeRow);

    var sel = h('select', { id: selId, class: 'kg-select' });
    NODES.slice().sort(function (a, b) { return a.label.localeCompare(b.label); }).forEach(function (n) {
      sel.appendChild(h('option', { value: n.id, text: n.label }));
    });
    var selWrap = h('div', { class: 'viz-field kg-pick' }, [h('label', { for: selId, text: 'Entity to look up' }), sel]);
    body.appendChild(selWrap);

    var plot = h('div', { class: 'kg-plot' });
    body.appendChild(plot);
    var legend = h('ul', { class: 'em-legend', 'aria-label': 'Communities' });
    COMMUNITIES.forEach(function (c) {
      legend.appendChild(h('li', null, [
        s('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' }, [s('circle', { cx: 7, cy: 7, r: 6, fill: c.color })]),
        c.name
      ]));
    });
    body.appendChild(legend);
    var panel = h('div', { class: 'kg-panel', 'aria-live': 'polite' });
    body.appendChild(panel);

    function textW(t) { return t.length * 6.6 + 6; } // rough label width at 12px

    function draw() {
      var W = Math.max(260, Math.round(width));
      var narrow = W < 480;
      // On a phone the picture is taller than wide, so labels don't collide.
      var H = Math.round(narrow ? Math.max(360, Math.min(520, W * 1.35)) : Math.max(300, Math.min(460, W * 0.75)));
      var pad = 22;
      var X = function (n) { return pad + n.x * (W - 2 * pad); };
      var Y = function (n) { return pad - 6 + n.y * (H - 2 * pad - 8); };
      var nb = mode === 'local' ? neighbours(focus).map(function (x) { return x.id; }) : [];
      var on = function (id) { return mode === 'global' || id === focus || nb.indexOf(id) >= 0; };

      var svg = s('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, class: 'kg-svg', role: 'group',
        'aria-label': mode === 'local'
          ? 'Knowledge graph with ' + BY_ID[focus].label + ' and its neighbours highlighted'
          : 'Knowledge graph with its three communities highlighted' });

      if (mode === 'global') {
        COMMUNITIES.forEach(function (c, ci) {
          var pts = NODES.filter(function (n) { return n.c === ci; }).map(function (n) { return [X(n), Y(n)]; });
          var hp = V.hull(pts);
          svg.appendChild(s('polygon', { class: 'kg-hull', fill: c.color, stroke: c.color,
            points: hp.map(function (p) { return p.join(','); }).join(' ') }));
        });
      }

      var labels = s('g');
      EDGES.forEach(function (e) {
        var a = BY_ID[e[0]], b = BY_ID[e[1]];
        var lit = mode === 'local' && (e[0] === focus || e[1] === focus);
        svg.appendChild(s('line', { class: 'kg-edge' + (lit ? ' lit' : '') + (mode === 'local' && !lit ? ' dim' : ''),
          x1: X(a), y1: Y(a), x2: X(b), y2: Y(b) }));
        if (lit && !narrow) {
          labels.appendChild(s('text', { class: 'kg-elabel', x: (X(a) + X(b)) / 2, y: (Y(a) + Y(b)) / 2 - 4,
            'text-anchor': 'middle', text: e[2] }));
        }
      });

      NODES.forEach(function (n) {
        var x = X(n), y = Y(n);
        var isFocus = mode === 'local' && n.id === focus;
        var tw = textW(n.label);
        var lx = Math.max(tw / 2 + 2, Math.min(W - tw / 2 - 2, x));
        var g = s('g', { class: 'kg-node' + (on(n.id) ? '' : ' dim') + (isFocus ? ' focus' : ''), tabindex: '0', role: 'button', 'data-id': n.id,
          'aria-label': n.label + ' (' + COMMUNITIES[n.c].name + '). Look it up.' }, [
          s('circle', { class: 'hit', cx: x, cy: y, r: 20 }),
          isFocus ? s('circle', { class: 'ring', cx: x, cy: y, r: 14 }) : null,
          s('circle', { class: 'dot', cx: x, cy: y, r: isFocus ? 10 : 8, fill: COMMUNITIES[n.c].color }),
          s('text', { class: 'kg-label', x: lx, y: y + 23, 'text-anchor': 'middle', text: n.label })
        ]);
        function pick(fromKeyboard) {
          focus = n.id;
          mode = 'local';
          render();
          // the picture was redrawn, so put keyboard focus back on the same node
          if (fromKeyboard) {
            var again = plot.querySelector('[data-id="' + n.id + '"]');
            if (again) again.focus();
          }
        }
        g.addEventListener('click', function () { pick(false); });
        g.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(true); }
        });
        svg.appendChild(g);
      });
      svg.appendChild(labels);

      plot.textContent = '';
      plot.appendChild(svg);
    }

    function drawPanel() {
      panel.textContent = '';
      if (mode === 'local') {
        var n = BY_ID[focus];
        var facts = neighbours(focus);
        panel.appendChild(h('p', { class: 'kg-q' }, ['Question: ', h('b', { text: '“What do the papers say about ' + n.label + '?”' })]));
        panel.appendChild(h('p', { text: 'Find the entity “' + n.label + '”, then follow its ' + facts.length +
          (facts.length === 1 ? ' link' : ' links') + ' one hop out. These facts go to the LLM:' }));
        var ul = h('ul', { class: 'kg-facts' });
        facts.forEach(function (f) { ul.appendChild(h('li', { text: f.text })); });
        panel.appendChild(ul);
        panel.appendChild(h('p', { class: 'kg-cost' }, ['Cost: ', h('b', { text: '1 LLM call' }), '. Fairly quick.']));
      } else {
        panel.appendChild(h('p', { class: 'kg-q' }, ['Question: ', h('b', { text: '“What are the main themes across all papers?”' })]));
        panel.appendChild(h('p', { text: 'No single entity answers this. Each community’s summary, written ahead of time during indexing, ' +
          'gets its own LLM call for a partial answer. One more call combines them.' }));
        var grid = h('ol', { class: 'kg-sums' });
        COMMUNITIES.forEach(function (c, i) {
          grid.appendChild(h('li', { class: 'kg-sum', style: 'border-top-color:' + c.color + ';animation-delay:' + (i * 0.35) + 's' }, [
            h('span', { class: 'kg-call', text: 'LLM call ' + (i + 1) }),
            h('h5', { text: c.name }),
            h('p', { text: c.summary })
          ]));
        });
        panel.appendChild(grid);
        panel.appendChild(h('div', { class: 'kg-arrow', 'aria-hidden': 'true', text: '↓ combine ↓' }));
        panel.appendChild(h('div', { class: 'kg-final' }, [
          h('span', { class: 'kg-call', text: 'LLM call ' + (COMMUNITIES.length + 1) }),
          h('p', { text: 'Main themes: (1) memory hardware design, such as pairing HBM with HBF; (2) how LLM inference uses that ' +
            'memory for weights and the KV cache; (3) the same speed-versus-cost trade-off in vector search indexes.' })
        ]));
        panel.appendChild(h('p', { class: 'kg-cost' }, ['Cost: ', h('b', { text: COMMUNITIES.length + ' + 1 = ' + (COMMUNITIES.length + 1) + ' LLM calls' }),
          '. With hundreds of communities in a real collection, this takes seconds or longer.']));
      }
    }

    function render() {
      modeBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', (i === 0) === (mode === 'local') ? 'true' : 'false'); });
      selWrap.style.display = mode === 'local' ? '' : 'none';
      sel.value = focus;
      draw();
      drawPanel();
    }

    sel.addEventListener('change', function () { focus = sel.value; render(); });

    render();
    return {
      resize: function (w) { width = w; draw(); }
    };
  });
})();
