/* RAG field guide: shared code for the interactive visualisations.
 *
 * Each visualisation lives in its own file and calls
 *   RAGViz.register(name, init)
 * for every <div class="viz" data-viz="name" data-title="..."> on the page.
 *
 * Sections that are not shown have display:none, so their width is 0. We never
 * call init() at page load. It runs the first time the box has a real width,
 * meaning its section became visible (the "on" class, hashchange or "read
 * everything" mode). init(body, width) may return { resize: function (width) {} },
 * which is called whenever the visible width changes.
 *
 * Errors are caught per visualisation, so one broken box never stops the others
 * or the page's own navigation.
 */
(function () {
  'use strict';

  var SVGNS = 'http://www.w3.org/2000/svg';
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var boxes = [];
  var idCount = 0;

  function setAttrs(el, attrs) {
    if (!attrs) return;
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    });
  }

  function append(el, kids) {
    if (kids === null || kids === undefined) return;
    if (!Array.isArray(kids)) kids = [kids];
    kids.forEach(function (k) {
      if (k === null || k === undefined || k === false) return;
      el.appendChild(typeof k === 'string' || typeof k === 'number' ? document.createTextNode(String(k)) : k);
    });
  }

  /* Build an HTML element: h('p', {class: 'x', text: 'hi'}) or h('div', null, [child, 'text']). */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    setAttrs(el, attrs);
    append(el, kids);
    return el;
  }

  /* Same for SVG elements. */
  function s(tag, attrs, kids) {
    var el = document.createElementNS(SVGNS, tag);
    setAttrs(el, attrs);
    append(el, kids);
    return el;
  }

  function reducedMotion() {
    return !!(motionQuery && motionQuery.matches);
  }

  function uid(prefix) {
    idCount += 1;
    return (prefix || 'viz') + '-' + idCount;
  }

  function fmt(n, digits) {
    var d = digits === undefined ? 2 : digits;
    return (n < 0 ? '−' : '') + Math.abs(n).toFixed(d);
  }

  /* Make an SVG element draggable with mouse, pen or touch. onMove(x, y) gets the
     pointer position in the SVG's viewBox units. Only the handle blocks touch
     scrolling, so the rest of the picture can still be scrolled past on a phone. */
  function drag(handle, svg, onMove, onEnd) {
    handle.style.touchAction = 'none';
    function at(e) {
      var r = svg.getBoundingClientRect();
      var vb = svg.viewBox.baseVal;
      if (!r.width || !r.height) return;
      onMove((e.clientX - r.left) * vb.width / r.width + vb.x, (e.clientY - r.top) * vb.height / r.height + vb.y);
    }
    function up(e) {
      handle.removeEventListener('pointermove', at);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      handle.classList.remove('dragging');
      try { handle.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
      if (onEnd) onEnd();
    }
    handle.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button > 0) return;
      e.preventDefault();
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* not supported */ }
      handle.classList.add('dragging');
      handle.addEventListener('pointermove', at);
      handle.addEventListener('pointerup', up);
      handle.addEventListener('pointercancel', up);
      at(e);
    });
  }

  /* Arrow-key movement for a focusable handle: calls onStep(dx, dy) with -1/0/1 (x5 with Shift). */
  function arrowKeys(el, onStep) {
    el.addEventListener('keydown', function (e) {
      var k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!k) return;
      e.preventDefault();
      var m = e.shiftKey ? 5 : 1;
      onStep(k[0] * m, k[1] * m);
    });
  }

  /* Hull around points (monotone chain), for shading a group of points. */
  function hull(points) {
    var p = points.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    if (p.length < 3) return p;
    function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    var lower = [], upper = [], i;
    for (i = 0; i < p.length; i++) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p[i]) <= 0) lower.pop();
      lower.push(p[i]);
    }
    for (i = p.length - 1; i >= 0; i--) {
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p[i]) <= 0) upper.pop();
      upper.push(p[i]);
    }
    upper.pop(); lower.pop();
    return lower.concat(upper);
  }

  function frame(el) {
    var title = el.getAttribute('data-title') || 'Visualisation';
    var body = h('div', { class: 'viz-body' });
    el.textContent = '';
    append(el, [
      h('div', { class: 'viz-head' }, [
        h('h4', { text: title }),
        h('span', { class: 'viz-tag', text: 'Illustrative example' })
      ]),
      body
    ]);
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', title + ', illustrative example');
    el.classList.add('viz-ready');
    return body;
  }

  function fail(box, err) {
    box.broken = true;
    if (window.console) console.error('[viz] "' + box.name + '" failed:', err);
    try {
      box.body.textContent = '';
      box.body.appendChild(h('p', {
        class: 'viz-err',
        text: 'This visualisation could not load. The text around it explains the same idea.'
      }));
    } catch (e) { /* nothing more we can do */ }
  }

  function update(box) {
    if (box.broken) return;
    var w = box.body.clientWidth;
    if (!w) return; // hidden section: do nothing until it is shown
    try {
      if (!box.inst) {
        box.width = w;
        box.inst = box.init(box.body, w) || {};
      } else if (Math.abs(w - box.width) >= 1) {
        box.width = w;
        if (typeof box.inst.resize === 'function') box.inst.resize(w);
      }
    } catch (err) {
      fail(box, err);
    }
  }

  /* Batch every trigger into one check on the next frame. Doing the work outside the
     ResizeObserver callback also avoids "ResizeObserver loop" warnings. */
  var queued = false;
  function checkAll() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(function () {
      queued = false;
      boxes.forEach(update);
    });
  }

  var ro = 'ResizeObserver' in window ? new ResizeObserver(checkAll) : null;
  if (!ro) window.addEventListener('resize', checkAll);
  window.addEventListener('hashchange', checkAll);
  if ('MutationObserver' in window) {
    var mo = new MutationObserver(checkAll);
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    Array.prototype.forEach.call(document.querySelectorAll('main section'), function (sec) {
      mo.observe(sec, { attributes: true, attributeFilter: ['class'] });
    });
  }

  function register(name, init) {
    var els = document.querySelectorAll('.viz[data-viz="' + name + '"]');
    Array.prototype.forEach.call(els, function (el) {
      var box = { name: name, init: init, inst: null, width: 0, broken: false, body: null };
      try {
        box.body = frame(el);
      } catch (err) {
        if (window.console) console.error('[viz] "' + name + '" failed:', err);
        return;
      }
      boxes.push(box);
      if (ro) ro.observe(box.body);
    });
    checkAll();
  }

  window.RAGViz = {
    register: register,
    h: h,
    s: s,
    reducedMotion: reducedMotion,
    uid: uid,
    fmt: fmt,
    drag: drag,
    arrowKeys: arrowKeys,
    hull: hull
  };
})();
