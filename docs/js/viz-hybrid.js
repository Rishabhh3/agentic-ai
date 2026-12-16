/* #retrieval: "Hybrid search".
   The same 6 made-up documents ranked by vector search and by keyword search (BM25),
   then merged with Reciprocal Rank Fusion: score = sum of 1 / (60 + rank).
   The two input rankings are hand-made for teaching, not output from real models. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h;

  var K = 60;
  var TOP = 3;
  var STOP = ['a', 'an', 'the', 'when', 'how', 'do', 'i', 'my', 'from', 'too', 'to', 'of', 'is', 'and', 'what', 'your', 'you'];

  // vec / kw: rank in that list (0 = not in the list). answer: the document that really answers.
  var QUERIES = [
    {
      label: 'Exact error code',
      q: 'Error E1047 when saving a file',
      docs: [
        { t: 'E1047: saving failed because the disk is full. Free up space and try again.', vec: 5, kw: 1, answer: true },
        { t: 'Autosave: where your drafts are kept.', vec: 2, kw: 0 },
        { t: 'Fixing problems when you save your work.', vec: 1, kw: 0 },
        { t: 'E1074: the network drive is offline.', vec: 3, kw: 0 },
        { t: 'A list of error messages and what they mean.', vec: 6, kw: 2 },
        { t: 'Keyboard shortcuts for exporting.', vec: 4, kw: 0 }
      ],
      note: 'Vector search put the document with the exact code 5th, outside the top 3: to an embedding, "E1047" ' +
        'looks much like any other error code. Keyword search matched "E1047" exactly and put it 1st. Merged, it comes 1st.'
    },
    {
      label: 'Paraphrase',
      q: 'How do I stop my laptop from getting too hot?',
      docs: [
        { t: 'Laptop running warm? Clean the fans and keep the vents clear to bring the temperature down.', vec: 1, kw: 4, answer: true },
        { t: 'Make your laptop battery last longer.', vec: 4, kw: 2 },
        { t: 'Stop apps from starting automatically.', vec: 6, kw: 1 },
        { t: 'Fan noise and thermal throttling explained.', vec: 2, kw: 0 },
        { t: 'How do I reset my laptop to factory settings?', vec: 5, kw: 3 },
        { t: 'Cooling pads: do they help?', vec: 3, kw: 0 }
      ],
      note: 'Keyword search put the answer 4th: it shares only the word "laptop", and shorter documents with ' +
        '"stop" or "laptop" score higher. Vector search understood that "too hot" means "warm" and "temperature" ' +
        'and put it 1st. Merged, it stays 1st.'
    }
  ];

  function words(text) { return text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); }
  function rrf(rank) { return rank ? 1 / (K + rank) : 0; }
  function f4(x) { return x.toFixed(4); }

  /* Doc text with the query's keywords highlighted. */
  function marked(text, terms) {
    var span = h('span');
    text.split(/(\s+)/).forEach(function (piece) {
      var w = piece.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (w && terms.indexOf(w) >= 0) span.appendChild(h('mark', { text: piece }));
      else span.appendChild(document.createTextNode(piece));
    });
    return span;
  }

  V.register('hybrid', function (body) {
    var current = 0;

    body.appendChild(h('p', { class: 'viz-lead', text:
      'Pick a query. Each column ranks the same 6 documents a different way. Reciprocal Rank Fusion (RRF) ' +
      'ignores the raw scores and only uses each document’s position in each list.' }));

    var row = h('div', { class: 'viz-row', role: 'group', 'aria-label': 'Query' });
    var btns = QUERIES.map(function (q, i) {
      var b = h('button', { type: 'button', class: 'viz-btn hy-chip', 'aria-pressed': 'false',
        onclick: function () { current = i; render(); } }, [h('span', { class: 'mini', text: q.label }), q.q]);
      row.appendChild(b);
      return b;
    });
    body.appendChild(row);

    var cols = h('div', { class: 'hy-cols' });
    var note = h('p', { class: 'hy-note', 'aria-live': 'polite' });
    body.appendChild(cols);
    body.appendChild(note);
    body.appendChild(h('p', { class: 'viz-note', text:
      'RRF score = 1 ÷ (60 + rank in vector list) + 1 ÷ (60 + rank in keyword list). A document missing from a list ' +
      'gets 0 from it. The 60 is the usual constant: it keeps one 1st place from outweighing everything else.' }));

    function item(doc, pos, extra, terms) {
      return h('li', { class: 'hy-item' + (pos && pos <= TOP ? ' top' : '') }, [
        h('span', { class: 'pos', text: pos ? String(pos) : '–' }),
        h('div', null, [
          terms ? marked(doc.t, terms) : h('span', { text: doc.t }),
          doc.answer ? h('span', { class: 'rr-tag good', text: '✓ the answer' }) : null,
          extra
        ])
      ]);
    }

    // `ranked` = how many items have a real rank (the keyword list may match fewer than TOP).
    function column(title, sub, lis, ranked) {
      var ol = h('ol', { class: 'hy-list' });
      var cutAfter = Math.min(TOP, ranked) - 1;
      lis.forEach(function (li, i) {
        ol.appendChild(li);
        if (i === cutAfter && lis.length > cutAfter + 1) {
          ol.appendChild(h('li', { class: 'rr-cut', 'aria-hidden': 'true', text: 'top ' + TOP + ' go to the reranker' }));
        }
      });
      return h('div', { class: 'hy-col' }, [h('h5', { text: title }), h('p', { class: 'sub', text: sub }), ol]);
    }

    function render() {
      var Q = QUERIES[current];
      btns.forEach(function (b, i) { b.setAttribute('aria-pressed', i === current ? 'true' : 'false'); });
      var terms = words(Q.q).filter(function (w) { return STOP.indexOf(w) < 0; });

      var byVec = Q.docs.slice().sort(function (a, b) { return a.vec - b.vec; });
      var inKw = Q.docs.filter(function (d) { return d.kw; }).sort(function (a, b) { return a.kw - b.kw; });
      var noKw = Q.docs.filter(function (d) { return !d.kw; });
      var merged = Q.docs.map(function (d) { return { d: d, score: rrf(d.vec) + rrf(d.kw) }; })
        .sort(function (a, b) { return b.score - a.score; });

      var vecCol = column('1. Vector search', 'By meaning', byVec.map(function (d) {
        return item(d, d.vec, null);
      }), byVec.length);
      var kwLis = inKw.map(function (d) { return item(d, d.kw, null, terms); });
      noKw.forEach(function (d) {
        var li = item(d, 0, h('span', { class: 'hy-none', text: 'no keyword match' }), terms);
        li.classList.add('none');
        kwLis.push(li);
      });
      var kwCol = column('2. Keyword search (BM25)', 'By matching words: ' + terms.join(', '), kwLis, inKw.length);
      var rrfCol = column('3. Merged with RRF', 'By the sum of 1 ÷ (60 + rank)', merged.map(function (m, i) {
        var d = m.d;
        var parts = [
          d.vec ? '1/(60+' + d.vec + ')' : '0',
          d.kw ? '1/(60+' + d.kw + ')' : '0'
        ];
        var vals = [f4(rrf(d.vec)), f4(rrf(d.kw))];
        return item(d, i + 1, h('div', { class: 'hy-math' }, [
          parts.join(' + ') + ' = ' + vals.join(' + ') + ' = ', h('b', { text: f4(m.score) })
        ]));
      }), merged.length);

      cols.textContent = '';
      cols.appendChild(vecCol);
      cols.appendChild(kwCol);
      cols.appendChild(rrfCol);
      note.textContent = Q.note;
    }

    render();
    return {};
  });
})();
