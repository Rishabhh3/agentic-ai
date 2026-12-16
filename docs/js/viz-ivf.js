/* #vector-db (c): "IVF clusters".
   35 made-up points, each assigned ahead of time to its nearest of 5 cluster
   centres. A search only looks inside the nprobe clusters whose centres are
   closest to the query, so a true nearest point just across a boundary can be missed. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h, s = V.s;

  var XMAX = 1.6, YMAX = 1; // data space
  var CENTRES = [[0.28, 0.27], [0.78, 0.22], [1.32, 0.3], [0.38, 0.76], [1.08, 0.74]];
  var POINTS = [[0.34,0.21],[0.25,0.11],[0.43,0.37],[0.19,0.18],[0.41,0.1],[0.17,0.29],[0.36,0.43],[0.96,0.07],[0.72,0.37],[0.8,0.12],
    [0.61,0.25],[0.72,0.24],[0.99,0.22],[0.92,0.23],[1.25,0.11],[1.19,0.29],[1.56,0.27],[1.28,0.42],[1.16,0.44],[1.26,0.51],
    [1.14,0.15],[0.56,0.6],[0.48,0.75],[0.36,0.69],[0.31,0.76],[0.29,0.83],[0.23,0.61],[0.37,0.82],[1.04,0.7],[1.22,0.76],
    [1.13,0.76],[1.12,0.86],[1.2,0.84],[0.97,0.54],[0.91,0.76]];
  var START = [0.74, 0.6]; // here the 2 nearest centres miss the true nearest point
  var COLORS = ['#ff8fa3', '#b9a3d6', '#f3b38a', '#e9dcef', '#9fd3c7'];
  var STEP = 0.02;

  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function nearestCentre(p) {
    var best = 0;
    CENTRES.forEach(function (c, i) { if (dist(p, c) < dist(p, CENTRES[best])) best = i; });
    return best;
  }
  var CELL = POINTS.map(nearestCentre); // assigned once, at "index build" time

  function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][n] || 'th'); }

  V.register('ivf', function (body, startWidth) {
    var width = startWidth;
    var query = START.slice();
    var nprobe = 2;
    var els = null;
    var probeId = V.uid('ivf-n');

    body.appendChild(h('p', { class: 'viz-lead', text:
      'Each point belongs to the cluster whose centre (✕) it was closest to when the index was built. ' +
      'A search compares the query (Q) with the 5 centres, then only looks inside the closest few clusters. ' +
      'Drag Q, or tab to it and use the arrow keys.' }));

    var probeLabel = h('label', { for: probeId });
    var probeIn = h('input', { type: 'range', id: probeId, min: 1, max: CENTRES.length, step: 1, value: nprobe });
    var resetBtn = h('button', { type: 'button', class: 'viz-btn', text: 'Put Q back' });
    body.appendChild(h('div', { class: 'iv-ctrl' }, [h('div', { class: 'viz-field' }, [probeLabel, probeIn]), resetBtn]));

    var plot = h('div', { class: 'iv-plot' });
    body.appendChild(plot);
    var out = h('div', { class: 'iv-out', 'aria-live': 'polite' });
    body.appendChild(out);

    function build() {
      var W = Math.max(260, Math.round(width));
      var pad = 16;
      // On a narrow screen, turn the picture 90 degrees (swap x and y) so it is tall
      // instead of a thin strip. Swapping axes keeps every distance the same.
      var tall = W < 480;
      var vw = tall ? YMAX : XMAX, vh = tall ? XMAX : YMAX; // view extents in data units
      var H = tall ? Math.round((W - 2 * pad) / vw * vh + 2 * pad)
                   : Math.round(Math.max(230, Math.min(420, W / XMAX * YMAX)));
      var k = Math.min((W - 2 * pad) / vw, (H - 2 * pad) / vh);
      var ox = (W - k * vw) / 2, oy = (H - k * vh) / 2;
      var X = function (p) { return ox + (tall ? p[1] : p[0]) * k; };
      var Y = function (p) { return oy + (tall ? p[0] : YMAX - p[1]) * k; };
      var toData = function (x, y) {
        var a = (x - ox) / k, b = (y - oy) / k;
        return tall ? [b, a] : [a, YMAX - b];
      };

      var svg = s('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, class: 'iv-svg', role: 'group',
        'aria-label': 'Points in 5 coloured clusters and a query point' });
      var hulls = s('g');
      var links = s('g');
      var dots = s('g');
      var marks = s('g');
      svg.appendChild(hulls);
      svg.appendChild(links);
      svg.appendChild(dots);
      svg.appendChild(marks);

      var hullEls = CENTRES.map(function (c, ci) {
        var pts = POINTS.filter(function (p, i) { return CELL[i] === ci; }).map(function (p) { return [X(p), Y(p)]; });
        var hp = V.hull(pts);
        var el = s('polygon', { class: 'iv-hull', points: hp.map(function (p) { return p.join(','); }).join(' '),
          fill: COLORS[ci], stroke: COLORS[ci] });
        hulls.appendChild(el);
        return el;
      });
      var dotEls = POINTS.map(function (p, i) {
        var el = s('circle', { class: 'iv-pt', cx: X(p), cy: Y(p), r: 4.5, fill: COLORS[CELL[i]] });
        dots.appendChild(el);
        return el;
      });
      CENTRES.forEach(function (c, ci) {
        var x = X(c), y = Y(c), r = 6;
        marks.appendChild(s('path', { class: 'iv-centre', stroke: COLORS[ci],
          d: 'M' + (x - r) + ' ' + (y - r) + 'L' + (x + r) + ' ' + (y + r) + 'M' + (x + r) + ' ' + (y - r) + 'L' + (x - r) + ' ' + (y + r) }));
      });
      var found = s('circle', { class: 'iv-found', r: 10 });
      var miss = s('circle', { class: 'iv-miss', r: 12 });
      var missLabel = s('text', { class: 'iv-missl', text: 'missed' });
      var foundLabel = s('text', { class: 'iv-foundl', text: 'best found' });
      marks.appendChild(found);
      marks.appendChild(miss);
      marks.appendChild(missLabel);
      marks.appendChild(foundLabel);

      var handle = s('g', { class: 'iv-q', tabindex: '0', role: 'button' }, [
        s('circle', { class: 'hit', r: 22 }),
        s('circle', { class: 'ring', r: 15 }),
        s('circle', { class: 'dot', r: 9 }),
        s('text', { class: 'qt', y: 4, 'text-anchor': 'middle', text: 'Q' })
      ]);
      marks.appendChild(handle);
      V.drag(handle, svg, function (x, y) {
        var d = toData(x, y);
        query = [clampX(d[0]), clampY(d[1])];
        update();
      });
      V.arrowKeys(handle, function (dx, dy) {
        // arrow keys move Q the way it looks on screen, also when the picture is turned
        var ddx = tall ? -dy : dx, ddy = tall ? dx : dy;
        query = [clampX(query[0] + ddx * STEP), clampY(query[1] + ddy * STEP)];
        update();
      });

      plot.textContent = '';
      plot.appendChild(svg);
      els = { X: X, Y: Y, hulls: hullEls, dots: dotEls, links: links, found: found, miss: miss,
        missLabel: missLabel, foundLabel: foundLabel, handle: handle, W: W };
    }

    function clampX(x) { return Math.round(Math.max(0.02, Math.min(XMAX - 0.02, x)) * 100) / 100; }
    function clampY(y) { return Math.round(Math.max(0.02, Math.min(YMAX - 0.02, y)) * 100) / 100; }

    function label(el, x, y) {
      // put the label on the side away from Q, but keep it inside the picture
      var onRight = els.X(query) <= x;
      if (onRight && x + 16 + 80 > els.W) onRight = false;
      if (!onRight && x - 16 - 80 < 0) onRight = true;
      el.setAttribute('x', onRight ? x + 16 : x - 16);
      el.setAttribute('y', y + 4);
      el.setAttribute('text-anchor', onRight ? 'start' : 'end');
    }

    function update() {
      var X = els.X, Y = els.Y;
      probeLabel.textContent = '';
      probeLabel.appendChild(document.createTextNode('Clusters to search (nprobe): '));
      probeLabel.appendChild(h('b', { text: nprobe + ' of ' + CENTRES.length }));

      var order = CENTRES.map(function (c, i) { return i; })
        .sort(function (a, b) { return dist(query, CENTRES[a]) - dist(query, CENTRES[b]); });
      var probed = order.slice(0, nprobe);

      els.hulls.forEach(function (el, ci) { el.classList.toggle('on', probed.indexOf(ci) >= 0); });
      var searched = 0, best = -1, truth = 0;
      POINTS.forEach(function (p, i) {
        var inside = probed.indexOf(CELL[i]) >= 0;
        els.dots[i].classList.toggle('off', !inside);
        if (inside) {
          searched++;
          if (best < 0 || dist(p, query) < dist(POINTS[best], query)) best = i;
        }
        if (dist(p, query) < dist(POINTS[truth], query)) truth = i;
      });

      els.links.textContent = '';
      probed.forEach(function (ci) {
        els.links.appendChild(s('line', { class: 'iv-link', x1: X(query), y1: Y(query), x2: X(CENTRES[ci]), y2: Y(CENTRES[ci]) }));
      });

      var fx = X(POINTS[best]), fy = Y(POINTS[best]);
      els.found.setAttribute('cx', fx);
      els.found.setAttribute('cy', fy);
      label(els.foundLabel, fx, fy);
      var missed = truth !== best;
      els.miss.style.display = missed ? '' : 'none';
      els.missLabel.style.display = missed ? '' : 'none';
      if (missed) {
        var mx = X(POINTS[truth]), my = Y(POINTS[truth]);
        els.miss.setAttribute('cx', mx);
        els.miss.setAttribute('cy', my);
        label(els.missLabel, mx, my);
        // if the labels would overlap, put "best found" on the other side
        if (Math.abs(my - fy) < 16 && Math.abs(mx - fx) < 90) {
          els.foundLabel.setAttribute('y', fy + 26);
        }
      }
      els.handle.setAttribute('transform', 'translate(' + X(query) + ' ' + Y(query) + ')');
      els.handle.setAttribute('aria-label', 'Query Q at (' + query[0].toFixed(2) + ', ' + query[1].toFixed(2) +
        '). Drag it, or use the arrow keys to move it.');

      out.textContent = '';
      out.appendChild(h('p', null, [
        'Searched ', h('b', { text: nprobe + ' of ' + CENTRES.length + ' clusters' }),
        ': compared Q with ' + CENTRES.length + ' centres, then ' + searched + ' of ' + POINTS.length + ' points.'
      ]));
      out.appendChild(h('p', null, ['Best found: distance ', h('b', { text: dist(POINTS[best], query).toFixed(2) }), '.']));
      if (missed) {
        var rank = order.indexOf(CELL[truth]) + 1;
        out.appendChild(h('p', { class: 'iv-bad' }, [
          'Missed: the true nearest point is at distance ' + dist(POINTS[truth], query).toFixed(2) +
          ', but it sits in the cluster whose centre is only the ' + ordinal(rank) + ' closest. ' +
          'Raise nprobe to ' + rank + ' to find it, at the cost of checking more points.'
        ]));
      } else {
        out.appendChild(h('p', { class: 'iv-good', text: 'This is the true nearest point, the same answer brute force would give.' }));
      }
    }

    probeIn.addEventListener('input', function () { nprobe = Number(probeIn.value); update(); });
    resetBtn.addEventListener('click', function () { query = START.slice(); update(); });

    build();
    update();
    return {
      resize: function (w) { width = w; build(); update(); }
    };
  });
})();
