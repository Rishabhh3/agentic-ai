/* #vector-db (b): "HNSW search".
   Three layers of the same 40 made-up 2D points: 4 on the top layer, 12 in the
   middle, all 40 at the bottom. Each node links to its nearest neighbours on
   its layer. Step through a greedy search: jump along links towards the query,
   drop a layer when no neighbour is closer, stop at the bottom. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h, s = V.s;

  var POINTS = [[0.59,0.33],[0.54,0.91],[0.65,0.52],[0.83,0.85],[0.12,0.92],[0.24,0.24],[0.94,0.13],[0.4,0.11],[0.11,0.65],[0.88,0.76],
    [0.72,0.13],[0.23,0.83],[0.18,0.1],[0.69,0.7],[0.08,0.36],[0.39,0.33],[0.76,0.34],[0.84,0.55],[0.23,0.47],[0.57,0.43],
    [0.41,0.56],[0.89,0.29],[0.61,0.08],[0.3,0.73],[0.74,0.44],[0.84,0.66],[0.45,0.23],[0.3,0.56],[0.7,0.9],[0.64,0.22],
    [0.44,0.77],[0.14,0.26],[0.74,0.57],[0.19,0.58],[0.82,0.17],[0.24,0.35],[0.51,0.52],[0.94,0.89],[0.57,0.78],[0.95,0.63]];
  var MIDDLE = [36, 6, 37, 4, 12, 1, 22, 17, 33, 14, 15, 16];
  var LAYERS = [POINTS.map(function (p, i) { return i; }), MIDDLE, MIDDLE.slice(0, 4)]; // index 0 = bottom
  var LINKS = 3;
  var ENTRY = LAYERS[2][0];
  var QUERIES = [[0.76, 0.2], [0.3, 0.77], [0.92, 0.7]];
  var LAYER_NAMES = ['Layer 0 (bottom): all 40 nodes, short links', 'Layer 1: 12 nodes', 'Layer 2 (top): 4 nodes, long jumps'];

  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  // Each node links to its LINKS nearest nodes on the same layer (both directions).
  var ADJ = LAYERS.map(function (ids) {
    var a = {};
    ids.forEach(function (i) { a[i] = []; });
    ids.forEach(function (i) {
      ids.filter(function (j) { return j !== i; })
        .sort(function (x, y) { return dist(POINTS[i], POINTS[x]) - dist(POINTS[i], POINTS[y]); })
        .slice(0, LINKS)
        .forEach(function (j) {
          if (a[i].indexOf(j) < 0) a[i].push(j);
          if (a[j].indexOf(i) < 0) a[j].push(i);
        });
    });
    return a;
  });

  /* Work out every step of the greedy search for query q. */
  function plan(q) {
    var steps = [];
    var cur = ENTRY;
    var checked = [cur];
    var path = [[2, cur]];
    steps.push({ type: 'start', layer: 2, cur: cur, checked: checked.slice(), path: path.slice() });
    for (var L = 2; L >= 0; L--) {
      for (;;) {
        var nb = ADJ[L][cur];
        nb.forEach(function (n) { if (checked.indexOf(n) < 0) checked.push(n); });
        var best = cur;
        nb.forEach(function (n) { if (dist(POINTS[n], q) < dist(POINTS[best], q)) best = n; });
        var from = cur;
        if (best !== cur) { cur = best; path.push([L, cur]); }
        steps.push({ type: 'look', layer: L, from: from, nb: nb.slice(), cur: cur, moved: best !== from,
          checked: checked.slice(), path: path.slice() });
        if (best === from) break;
      }
      if (L > 0) {
        path.push([L - 1, cur]);
        steps.push({ type: 'down', layer: L - 1, cur: cur, checked: checked.slice(), path: path.slice() });
      }
    }
    var truth = 0;
    POINTS.forEach(function (p, i) { if (dist(p, q) < dist(POINTS[truth], q)) truth = i; });
    steps.push({ type: 'done', layer: 0, cur: cur, truth: truth, checked: checked.slice(), path: path.slice() });
    return steps;
  }

  V.register('hnsw', function (body, startWidth) {
    var width = startWidth;
    var query = QUERIES[0].slice();
    var queryIdx = 0;
    var steps = plan(query);
    var at = 0;
    var timer = 0;
    var geo = null;

    body.appendChild(h('p', { class: 'viz-lead', text:
      'The same made-up points on three layers. The search starts at the top, where a few long links cover ' +
      'the whole space, then drops down a layer whenever no neighbour is closer to the query (Q). ' +
      'Press Step, or tap anywhere on a layer to move Q.' }));

    var qRow = h('div', { class: 'viz-row', role: 'group', 'aria-label': 'Query position' });
    var qBtns = QUERIES.map(function (q, i) {
      var b = h('button', { type: 'button', class: 'viz-btn', 'aria-pressed': 'false', text: 'Query ' + (i + 1),
        onclick: function () { setQuery(QUERIES[i].slice(), i); } });
      qRow.appendChild(b);
      return b;
    });
    body.appendChild(qRow);

    var stepBtn = h('button', { type: 'button', class: 'viz-btn primary', text: 'Step' });
    var playBtn = h('button', { type: 'button', class: 'viz-btn', text: 'Play' });
    var resetBtn = h('button', { type: 'button', class: 'viz-btn', text: 'Reset' });
    body.appendChild(h('div', { class: 'viz-row' }, [stepBtn, playBtn, resetBtn]));

    var count = h('p', { class: 'hn-count' });
    body.appendChild(count);
    var plot = h('div', { class: 'hn-plot' });
    body.appendChild(plot);
    var key = h('ul', { class: 'hn-key', 'aria-label': 'Key' });
    [['<circle cx="7" cy="7" r="4" fill="#8f7aa8"/>', 'not checked yet'],
     ['<circle cx="7" cy="7" r="4" fill="#e9dcef"/>', 'distance to Q worked out'],
     ['<circle cx="7" cy="7" r="5" fill="none" stroke="#ff8fa3" stroke-width="2"/>', 'where the search is now'],
     ['<line x1="1" y1="7" x2="13" y2="7" stroke="#fff" stroke-opacity=".6" stroke-dasharray="2 3"/>', 'neighbours being compared'],
     ['<line x1="1" y1="7" x2="13" y2="7" stroke="#ff8fa3" stroke-width="3"/>', 'path taken']].forEach(function (k) {
      var icon = s('svg', { width: 14, height: 14, viewBox: '0 0 14 14', 'aria-hidden': 'true' });
      icon.innerHTML = k[0];
      key.appendChild(h('li', null, [icon, k[1]]));
    });
    body.appendChild(key);
    var status = h('p', { class: 'hn-status', 'aria-live': 'polite' });
    body.appendChild(status);

    function setQuery(q, idx) {
      stop();
      query = q;
      queryIdx = idx;
      steps = plan(query);
      at = 0;
      render();
    }

    function stop() {
      if (timer) { clearInterval(timer); timer = 0; }
      playBtn.textContent = 'Play';
    }

    function build() {
      var W = Math.max(260, Math.round(width));
      var bandH = Math.round(Math.max(110, Math.min(170, W * 0.3)));
      var gap = 30, top = 22;
      var skew = Math.round(W * 0.1);
      var bands = [];
      for (var i = 0; i < 3; i++) {
        var y0 = top + (2 - i) * (bandH + gap); // top layer is drawn first
        bands[i] = { y0: y0, h: bandH };
      }
      var H = top + 3 * bandH + 2 * gap + 8;
      var padX = 16, padY = 12;
      var innerW = W - skew - 2 * padX;
      geo = {
        W: W, H: H, bands: bands, skew: skew,
        // Map a point (0..1, 0..1, y up) onto a layer, slanted like a sheet seen from above.
        xy: function (p, L) {
          var b = bands[L];
          var y = b.y0 + padY + (1 - p[1]) * (b.h - 2 * padY);
          var x = padX + p[0] * innerW + skew * (1 - (y - b.y0) / b.h);
          return [x, y];
        },
        // Inverse of xy, for tapping to place the query.
        inv: function (x, y) {
          for (var L = 0; L < 3; L++) {
            var b = bands[L];
            if (y >= b.y0 - gap / 2 && y <= b.y0 + b.h + gap / 2) {
              var yy = Math.max(b.y0 + padY, Math.min(b.y0 + b.h - padY, y));
              var py = 1 - (yy - b.y0 - padY) / (b.h - 2 * padY);
              var px = (x - padX - skew * (1 - (yy - b.y0) / b.h)) / innerW;
              return [Math.max(0.02, Math.min(0.98, px)), Math.max(0.02, Math.min(0.98, py))];
            }
          }
          return null;
        }
      };
    }

    function draw() {
      var st = steps[at];
      var W = geo.W, H = geo.H;
      var svg = s('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, class: 'hn-svg', role: 'img',
        'aria-label': 'Three stacked layers of points with the search path drawn on them. ' + status.textContent });

      for (var L = 2; L >= 0; L--) {
        var b = geo.bands[L];
        var g = s('g', { class: 'hn-layer' + (st.layer === L ? ' on' : '') });
        var c1 = [geo.skew, b.y0], c2 = [W, b.y0], c3 = [W - geo.skew, b.y0 + b.h], c4 = [0, b.y0 + b.h];
        g.appendChild(s('polygon', { class: 'hn-sheet', points: [c1, c2, c3, c4].map(function (c) { return c.join(','); }).join(' ') }));
        g.appendChild(s('text', { class: 'hn-name', x: geo.skew + 4, y: b.y0 - 7, text: LAYER_NAMES[L] }));

        // links
        var seen = {};
        LAYERS[L].forEach(function (i) {
          ADJ[L][i].forEach(function (j) {
            var key = i < j ? i + '-' + j : j + '-' + i;
            if (seen[key]) return;
            seen[key] = 1;
            var p = geo.xy(POINTS[i], L), q = geo.xy(POINTS[j], L);
            g.appendChild(s('line', { class: 'hn-edge', x1: p[0], y1: p[1], x2: q[0], y2: q[1] }));
          });
        });

        // comparing: lines from the current node to the neighbours being checked
        if (st.type === 'look' && st.layer === L) {
          st.nb.forEach(function (n) {
            var p = geo.xy(POINTS[st.from], L), q = geo.xy(POINTS[n], L);
            g.appendChild(s('line', { class: 'hn-cmp', x1: p[0], y1: p[1], x2: q[0], y2: q[1] }));
          });
        }

        // nodes
        var r = [3.5, 5, 6.5][L];
        LAYERS[L].forEach(function (i) {
          var p = geo.xy(POINTS[i], L);
          var cls = 'hn-node' + (st.checked.indexOf(i) >= 0 ? ' checked' : '');
          g.appendChild(s('circle', { class: cls, cx: p[0], cy: p[1], r: r }));
        });

        // the query, shown on every layer
        var qp = geo.xy(query, L);
        g.appendChild(s('circle', { class: 'hn-q', cx: qp[0], cy: qp[1], r: 7 }));
        g.appendChild(s('text', { class: 'hn-qt', x: qp[0], y: qp[1] + 3.5, 'text-anchor': 'middle', text: 'Q' }));
        svg.appendChild(g);
      }

      // path so far (within a layer: solid; between layers: dashed drop)
      var path = st.path;
      for (var k = 1; k < path.length; k++) {
        var a = geo.xy(POINTS[path[k - 1][1]], path[k - 1][0]);
        var c = geo.xy(POINTS[path[k][1]], path[k][0]);
        var drop = path[k - 1][0] !== path[k][0];
        svg.appendChild(s('line', { class: drop ? 'hn-drop' : 'hn-path', x1: a[0], y1: a[1], x2: c[0], y2: c[1] }));
      }
      // current node
      var cp = geo.xy(POINTS[st.cur], st.layer);
      svg.appendChild(s('circle', { class: 'hn-cur', cx: cp[0], cy: cp[1], r: 10 }));
      if (st.type === 'done' && st.truth !== st.cur) {
        var tp = geo.xy(POINTS[st.truth], 0);
        svg.appendChild(s('circle', { class: 'hn-miss', cx: tp[0], cy: tp[1], r: 11 }));
      }

      svg.addEventListener('click', function (e) {
        var r2 = svg.getBoundingClientRect();
        var p = geo.inv((e.clientX - r2.left) * W / r2.width, (e.clientY - r2.top) * H / r2.height);
        if (p) setQuery([Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100], -1);
      });

      plot.textContent = '';
      plot.appendChild(svg);
    }

    function describe(st) {
      var layerName = 'layer ' + st.layer;
      if (st.type === 'start') return 'Start at the entry point on the top layer. Only 4 nodes live here, so each link is a long jump.';
      if (st.type === 'look') {
        return 'On ' + layerName + ': compare the ' + st.nb.length + ' linked neighbours with Q. ' +
          (st.moved ? 'One of them is closer, so jump to it.' : 'None is closer than where we are, so this layer is done.');
      }
      if (st.type === 'down') return 'Go down to ' + layerName + ', starting from the same node. ' +
        (st.layer === 0 ? 'Every node is here, with short links.' : 'More nodes here, shorter links.');
      var msg = 'Finished on the bottom layer: no neighbour is closer. Checked ' + st.checked.length + ' of ' + POINTS.length + ' nodes. ';
      return msg + (st.truth === st.cur
        ? 'Brute force agrees: this is the true nearest node.'
        : 'Brute force would have found a slightly closer node (dashed ring). HNSW is approximate and occasionally misses one.');
    }

    function render() {
      var st = steps[at];
      qBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', i === queryIdx ? 'true' : 'false'); });
      count.textContent = '';
      count.appendChild(h('span', null, ['Step ', h('b', { text: String(at + 1) }), ' of ' + steps.length]));
      count.appendChild(h('span', null, ['Nodes checked: ', h('b', { text: String(st.checked.length) })]));
      count.appendChild(h('span', null, ['Brute force would check ', h('b', { text: String(POINTS.length) })]));
      status.textContent = describe(st);
      stepBtn.setAttribute('aria-disabled', at >= steps.length - 1 ? 'true' : 'false');
      draw();
    }

    stepBtn.addEventListener('click', function () { stop(); if (at < steps.length - 1) { at++; render(); } });
    resetBtn.addEventListener('click', function () { stop(); at = 0; render(); });
    playBtn.addEventListener('click', function () {
      if (timer) { stop(); return; }
      if (V.reducedMotion()) { at = steps.length - 1; render(); return; } // no animation: show the end state
      if (at >= steps.length - 1) at = 0;
      render();
      playBtn.textContent = 'Pause';
      timer = setInterval(function () {
        if (at >= steps.length - 1) { stop(); return; }
        at++;
        render();
        if (at >= steps.length - 1) stop();
      }, 1000);
    });

    build();
    render();
    return {
      resize: function (w) { width = w; build(); draw(); }
    };
  });
})();
