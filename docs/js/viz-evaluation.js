/* #evaluation: "Metrics calculator".
   Mark which of 10 retrieved chunks are relevant, choose k, and see Recall@k,
   Precision@k and the reciprocal rank worked out. The results list is made up. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h;

  var QUESTION = 'What are the write limits of HBF?';
  var RESULTS = [
    { t: 'HBF stacks flash dies the way HBM stacks DRAM.' },
    { t: 'HBF cells wear out after a limited number of writes.', rel: true },
    { t: 'HBM gives GPUs very high memory bandwidth.' },
    { t: 'The H3 paper pairs HBM with HBF for inference.' },
    { t: 'Flash write endurance is counted in program/erase cycles.', rel: true },
    { t: 'The KV cache grows with the length of the context.' },
    { t: 'SRAM is faster than DRAM but costs more per bit.' },
    { t: 'Flash suits read-heavy data such as model weights.' },
    { t: 'HBF should not hold data rewritten often, like the KV cache.', rel: true },
    { t: 'DiskANN keeps most of its index on SSD.' }
  ];
  var MAX_MISSED = 5;

  function f2(x) { return x.toFixed(2); }

  V.register('metrics', function (body) {
    var rel = RESULTS.map(function (r) { return !!r.rel; });
    var k = 5;
    var missed = 0;
    var kId = V.uid('ev-k');

    body.appendChild(h('p', { class: 'ev-q' }, ['Test question: ', h('b', { text: '“' + QUESTION + '”' })]));
    body.appendChild(h('p', { class: 'viz-lead', text:
      'These are the 10 chunks the search returned, best first. Click a chunk to mark it relevant or not, ' +
      'and move the slider to change k, how many top results you count.' }));

    var kLabel = h('label', { for: kId });
    var kIn = h('input', { type: 'range', id: kId, min: 1, max: RESULTS.length, step: 1, value: k });
    body.appendChild(h('div', { class: 'viz-field' }, [kLabel, kIn]));

    var missedOut = h('output', { 'aria-live': 'polite' });
    var minus = h('button', { type: 'button', class: 'viz-btn', 'aria-label': 'One fewer missed chunk', text: '−' });
    var plus = h('button', { type: 'button', class: 'viz-btn', 'aria-label': 'One more missed chunk', text: '+' });
    body.appendChild(h('div', { class: 'ev-step' }, [
      h('span', { text: 'Relevant chunks the search never returned:' }), minus, missedOut, plus
    ]));

    var list = h('ol', { class: 'ev-list', 'aria-label': 'Retrieved chunks' });
    var cut = h('li', { class: 'ev-cut', 'aria-hidden': 'true' });
    var rows = RESULTS.map(function (r, i) {
      var st = h('span', { class: 'st' });
      var btn = h('button', { type: 'button', class: 'viz-btn ev-item', 'aria-pressed': 'false' }, [
        h('span', { class: 'n', text: '#' + (i + 1) }),
        h('span', { class: 't', text: r.t }),
        st
      ]);
      btn.addEventListener('click', function () { rel[i] = !rel[i]; render(); });
      return { li: h('li', null, [btn]), btn: btn, st: st };
    });
    body.appendChild(list);
    // Pinned to the bottom of the screen while the list is scrolled, so a tap's effect is visible on phones.
    var live = h('p', { class: 'ev-live', 'aria-live': 'polite' });
    body.appendChild(live);

    function metric(title) {
      var big = h('div', { class: 'big' });
      var bar = h('i');
      var f = h('p', { class: 'f' });
      var p = h('p', { class: 'p' });
      var el = h('div', { class: 'ev-m' }, [h('h5', { text: title }), big, h('div', { class: 'bar', 'aria-hidden': 'true' }, [bar]), f, p]);
      return { el: el, title: title, big: big, bar: bar, f: f, p: p };
    }
    var mRecall = metric('');
    var mPrec = metric('');
    var mRR = metric('');
    body.appendChild(h('div', { class: 'ev-metrics' }, [mRecall.el, mPrec.el, mRR.el]));
    body.appendChild(h('p', { class: 'viz-note', text:
      'MRR is the reciprocal rank averaged over every question in your test set. This calculator shows one question.' }));

    function set(m, title, value, formula, plain) {
      m.el.querySelector('h5').textContent = title;
      m.big.textContent = value === null ? '—' : f2(value);
      m.bar.style.width = (value === null ? 0 : Math.round(value * 100)) + '%';
      m.f.textContent = formula;
      m.p.textContent = plain;
    }

    function render() {
      kLabel.textContent = '';
      kLabel.appendChild(document.createTextNode('k = '));
      kLabel.appendChild(h('b', { text: String(k) }));
      kLabel.appendChild(document.createTextNode(' (count the top ' + k + (k === 1 ? ' result)' : ' results)')));
      missedOut.textContent = String(missed);
      minus.setAttribute('aria-disabled', missed <= 0 ? 'true' : 'false');
      plus.setAttribute('aria-disabled', missed >= MAX_MISSED ? 'true' : 'false');

      list.textContent = '';
      rows.forEach(function (r, i) {
        r.btn.setAttribute('aria-pressed', rel[i] ? 'true' : 'false');
        r.st.textContent = rel[i] ? '✓ relevant' : 'not relevant';
        r.li.className = i < k ? '' : 'out';
        list.appendChild(r.li);
        if (i === k - 1 && k < RESULTS.length) {
          cut.textContent = 'top ' + k + ' ends here';
          list.appendChild(cut);
        }
      });

      var hitsInK = 0, firstPos = 0;
      for (var i = 0; i < k; i++) {
        if (rel[i]) { hitsInK++; if (!firstPos) firstPos = i + 1; }
      }
      var retrievedRel = rel.filter(Boolean).length;
      var totalRel = retrievedRel + missed;

      // Recall@k
      if (!totalRel) {
        set(mRecall, 'Recall@' + k, null,
          'relevant in top ' + k + ' ÷ all relevant = ' + hitsInK + ' ÷ 0',
          'Nothing is marked relevant, so recall can’t be worked out. Mark at least one chunk.');
      } else {
        set(mRecall, 'Recall@' + k, hitsInK / totalRel,
          'relevant in top ' + k + ' ÷ all relevant = ' + hitsInK + ' ÷ ' + totalRel + ' = ' + f2(hitsInK / totalRel),
          hitsInK + ' of the ' + totalRel + ' relevant ' + (totalRel === 1 ? 'chunk' : 'chunks') + ' made it into the top ' + k + '.' +
          (missed ? ' ' + missed + ' never came back at all, so recall can’t reach 1 whatever k is.' : ''));
      }

      // Precision@k
      set(mPrec, 'Precision@' + k, hitsInK / k,
        'relevant in top ' + k + ' ÷ k = ' + hitsInK + ' ÷ ' + k + ' = ' + f2(hitsInK / k),
        hitsInK + ' of the ' + k + ' chunks the LLM would see ' + (hitsInK === 1 ? 'is' : 'are') + ' useful; ' +
        (k - hitsInK) + ' ' + (k - hitsInK === 1 ? 'is' : 'are') + ' noise.');

      // Reciprocal rank (within the top k)
      if (firstPos) {
        set(mRR, 'Reciprocal rank', 1 / firstPos,
          '1 ÷ position of first relevant = 1 ÷ ' + firstPos + ' = ' + f2(1 / firstPos),
          'The first useful chunk is at position ' + firstPos + '.');
      } else {
        set(mRR, 'Reciprocal rank', 0,
          'no relevant chunk in the top ' + k + ' → 0',
          'No useful chunk in the top ' + k + ', so this question scores 0.');
      }

      live.textContent = '';
      [['Recall@' + k, totalRel ? f2(hitsInK / totalRel) : '\u2014'],
       ['Precision@' + k, f2(hitsInK / k)],
       ['Reciprocal rank', firstPos ? f2(1 / firstPos) : '0.00']].forEach(function (m) {
        live.appendChild(h('span', null, [m[0] + ' ', h('b', { text: m[1] })]));
      });
    }

    kIn.addEventListener('input', function () { k = Number(kIn.value); render(); });
    minus.addEventListener('click', function () { if (missed > 0) { missed--; render(); } });
    plus.addEventListener('click', function () { if (missed < MAX_MISSED) { missed++; render(); } });

    render();
    return {};
  });
})();
