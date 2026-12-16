/* #reranking: "Before vs after".
   The same 8 chunks, ordered by vector similarity and then by a reranker's score.
   Every score here is made up for teaching, not produced by a real model. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h;

  var QUESTION = 'Which memory types are not volatile?';
  var TOP_N = 3; // how many chunks go to the LLM

  // cos: similarity from the vector search. rr: reranker relevance score (0-1).
  // tag: 'good' answers the question, 'bad' looks similar but says the opposite.
  var CHUNKS = [
    { t: 'DRAM and SRAM are volatile: they lose their data without power.', cos: 0.91, rr: 0.08, tag: 'bad' },
    { t: 'Volatile memory needs constant power to keep its contents.', cos: 0.88, rr: 0.12 },
    { t: 'Memory types differ in speed, cost and volatility.', cos: 0.86, rr: 0.35 },
    { t: 'Flash memory is non-volatile and keeps data when powered off.', cos: 0.84, rr: 0.94, tag: 'good' },
    { t: 'HBM stacks DRAM dies right next to the GPU.', cos: 0.80, rr: 0.05 },
    { t: 'ROM and EEPROM keep their contents without power.', cos: 0.78, rr: 0.89, tag: 'good' },
    { t: 'NAND flash in SSDs stores data even when switched off.', cos: 0.75, rr: 0.81, tag: 'good' },
    { t: 'SRAM is faster than DRAM but costs more per bit.', cos: 0.72, rr: 0.04 }
  ];

  function orderBy(key) {
    return CHUNKS.map(function (c, i) { return i; })
      .sort(function (a, b) { return CHUNKS[b][key] - CHUNKS[a][key]; });
  }
  var VEC = orderBy('cos');
  var RR = orderBy('rr');

  function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][n] || 'th'); }

  function tagEl(c) {
    if (c.tag === 'good') return h('span', { class: 'rr-tag good', text: '✓ answers it' });
    if (c.tag === 'bad') return h('span', { class: 'rr-tag bad', text: '✗ opposite' });
    return null;
  }

  function makeItem(i) {
    var c = CHUNKS[i];
    var pos = h('span', { class: 'pos' });
    var score = h('span', { class: 'sc' });
    var move = h('span', { class: 'rr-move' });
    var li = h('li', { class: 'rr-item' }, [
      pos,
      h('div', null, [h('span', { text: c.t }), h('div', { class: 'meta' }, [score, tagEl(c), move])])
    ]);
    return { li: li, pos: pos, score: score, move: move, i: i };
  }

  function cutLine() {
    return h('li', { class: 'rr-cut', 'aria-hidden': 'true', text: 'top ' + TOP_N + ' go to the LLM' });
  }

  function fill(list, items, order, cut) {
    list.textContent = '';
    order.forEach(function (i, p) {
      list.appendChild(items[i].li);
      if (p === TOP_N - 1) list.appendChild(cut);
    });
  }

  function countGood(order) {
    return order.slice(0, TOP_N).filter(function (i) { return CHUNKS[i].tag === 'good'; }).length;
  }

  V.register('rerank', function (body) {
    var reranked = false;
    var animTimer = 0;

    body.appendChild(h('p', { class: 'rr-q' }, ['Question: ', h('b', { text: '“' + QUESTION + '”' })]));
    body.appendChild(h('p', { class: 'viz-lead', text:
      'The vector search returned these 8 chunks. Only the top ' + TOP_N + ' fit in the prompt. ' +
      'Run the reranker to re-sort the same chunks by how well each one answers the question.' }));

    var btn = h('button', { type: 'button', class: 'viz-btn primary', 'aria-pressed': 'false' });

    var leftList = h('ol', { class: 'rr-list' });
    var rightList = h('ol', { class: 'rr-list' });
    var rightSub = h('p', { class: 'sub' });
    // On narrow screens the columns stack, so the button sits between them,
    // right above the list that moves. On wide screens it sits above both.
    body.appendChild(h('div', { class: 'rr-cols' }, [
      h('div', { class: 'rr-col a' }, [
        h('h5', { text: '1. Vector search order' }),
        h('p', { class: 'sub', text: 'Sorted by cosine similarity (fast, rough)' }),
        leftList
      ]),
      h('div', { class: 'rr-act' }, [btn]),
      h('div', { class: 'rr-col b' }, [
        h('h5', { text: '2. After the reranker' }),
        rightSub,
        rightList
      ])
    ]));
    var status = h('p', { class: 'rr-status', 'aria-live': 'polite' });
    body.appendChild(status);

    var leftItems = CHUNKS.map(function (c, i) { return makeItem(i); });
    var rightItems = CHUNKS.map(function (c, i) { return makeItem(i); });
    var rightCut = cutLine();

    fill(leftList, leftItems, VEC, cutLine());
    VEC.forEach(function (i, p) {
      var it = leftItems[i];
      it.pos.textContent = String(p + 1);
      it.li.classList.toggle('top', p < TOP_N);
      it.score.textContent = 'cos ' + CHUNKS[i].cos.toFixed(2);
    });

    function labelRight() {
      var order = reranked ? RR : VEC;
      order.forEach(function (i, p) {
        var it = rightItems[i];
        it.pos.textContent = String(p + 1);
        it.li.classList.toggle('top', p < TOP_N);
        it.score.textContent = reranked ? 'rerank ' + CHUNKS[i].rr.toFixed(2) : 'cos ' + CHUNKS[i].cos.toFixed(2);
        var d = VEC.indexOf(i) - p;
        it.move.textContent = !reranked || d === 0 ? '' : (d > 0 ? '↑ up ' + d : '↓ down ' + (-d));
      });
    }

    function apply(animate) {
      var order = reranked ? RR : VEC;
      var items = order.map(function (i) { return rightItems[i]; });
      var before = animate ? items.map(function (it) { return it.li.getBoundingClientRect().top; }) : null;

      fill(rightList, rightItems, order, rightCut);
      labelRight();

      btn.textContent = reranked ? 'Back to vector order' : 'Run the reranker';
      btn.setAttribute('aria-pressed', reranked ? 'true' : 'false');
      rightSub.textContent = reranked
        ? 'Sorted by the cross-encoder’s score (slow, careful)'
        : 'Not run yet: same order as the vector search';

      var trap = CHUNKS.map(function (c, i) { return i; }).filter(function (i) { return CHUNKS[i].tag === 'bad'; })[0];
      if (reranked) {
        status.textContent = 'Now ' + countGood(RR) + ' of the top ' + TOP_N + ' chunks answer the question (before: ' +
          countGood(VEC) + '). “' + CHUNKS[trap].t.split(':')[0] + '” fell from ' + ordinal(VEC.indexOf(trap) + 1) +
          ' to ' + ordinal(RR.indexOf(trap) + 1) + ': similar words, opposite meaning.';
      } else {
        status.textContent = 'By vector similarity alone, ' + countGood(VEC) + ' of the top ' + TOP_N +
          ' chunks answer the question, and the 1st one says the opposite.';
      }

      clearTimeout(animTimer);
      if (!animate) {
        items.forEach(function (it) { it.li.style.transition = ''; it.li.style.transform = ''; });
        return;
      }
      // FLIP: start each item where it was, then slide it to its new place.
      items.forEach(function (it, k) {
        var dy = before[k] - it.li.getBoundingClientRect().top;
        it.li.style.transition = 'none';
        it.li.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
      });
      void rightList.offsetHeight; // apply the start positions before animating
      items.forEach(function (it) {
        it.li.style.transition = 'transform 800ms cubic-bezier(.2,.7,.2,1)';
        it.li.style.transform = '';
      });
      animTimer = setTimeout(function () {
        items.forEach(function (it) { it.li.style.transition = ''; });
      }, 900);
    }

    btn.addEventListener('click', function () {
      reranked = !reranked;
      apply(!V.reducedMotion());
    });

    apply(false);
    return {};
  });
})();
