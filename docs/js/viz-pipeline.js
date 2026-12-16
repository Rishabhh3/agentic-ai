/* #pipeline: "The pipeline in motion".
   A dot travels through the indexing steps, then the answering steps, with a one-line
   explanation of each and what is being passed along. The numbers are illustrative. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h;

  var LANES = [
    { name: 'A. Indexing (done ahead of time)', steps: [
      { n: 'Load', say: 'Pull documents from their sources: PDFs, web pages, Drive, databases.', carry: '120 files' },
      { n: 'Parse and clean', say: 'Pull out the text; handle tables, headers, footers and junk.', carry: 'clean text' },
      { n: 'Chunk', say: 'Split the text into pieces small enough for the embedding model.', carry: '4,800 chunks' },
      { n: 'Embed', say: 'Turn every chunk into a vector with the embedding model.', carry: '4,800 vectors' },
      { n: 'Store', say: 'Save vectors, chunk text and metadata (doc_id, hash, permissions) in the vector DB.', carry: 'a searchable index' },
      { n: 'Keep updated', say: 'When documents are added, edited or deleted, update only what changed.', carry: 'an up-to-date index' }
    ] },
    { name: 'B. Answering (every question)', steps: [
      { n: 'Rewrite question', say: 'Fix vague wording, split complex questions, add context from the chat.', carry: 'a clearer question' },
      { n: 'Retrieve', say: 'Vector and keyword search, with metadata filters, cast a wide net quickly.', carry: '50 candidate chunks' },
      { n: 'Rerank', say: 'Read the question with each candidate and keep only the best few.', carry: '5 best chunks' },
      { n: 'Build prompt', say: 'Instructions + labelled chunks + the question.', carry: 'one prompt' },
      { n: 'Generate', say: 'The LLM writes the answer from the chunks and cites its sources.', carry: 'an answer with sources' }
    ] }
  ];
  var FLAT = [];
  LANES.forEach(function (lane, li) { lane.steps.forEach(function (s) { FLAT.push({ lane: li, s: s }); }); });

  V.register('pipeline', function (body) {
    var at = -1;  // -1 = not started
    var timer = 0;

    body.appendChild(h('p', { class: 'viz-lead', text:
      'Press Play to follow the work through both halves, or step through it. Click any step to jump there.' }));

    var prevBtn = h('button', { type: 'button', class: 'viz-btn', text: '← Prev' });
    var playBtn = h('button', { type: 'button', class: 'viz-btn primary', text: 'Play' });
    var nextBtn = h('button', { type: 'button', class: 'viz-btn', text: 'Next →' });
    body.appendChild(h('div', { class: 'viz-row' }, [prevBtn, playBtn, nextBtn]));

    var track = h('div', { class: 'pp-track' });
    var dot = h('span', { class: 'pp-dot', 'aria-hidden': 'true' });
    var stepBtns = [];
    LANES.forEach(function (lane) {
      var row = h('ol', { class: 'pp-steps' });
      lane.steps.forEach(function (s, k) {
        var idx = stepBtns.length;
        var b = h('button', { type: 'button', class: 'pp-step', text: s.n, onclick: function () { stop(); go(idx); } });
        row.appendChild(h('li', null, [b, k < lane.steps.length - 1 ? h('span', { class: 'pp-arr', 'aria-hidden': 'true', text: '→' }) : null]));
        stepBtns.push(b);
      });
      track.appendChild(h('div', { class: 'pp-lane' }, [h('p', { class: 'pp-name', text: lane.name }), row]));
    });
    track.appendChild(dot);
    body.appendChild(track);

    var info = h('div', { class: 'pp-info', 'aria-live': 'polite' });
    body.appendChild(info);

    function placeDot() {
      if (at < 0) { dot.style.opacity = '0'; return; }
      var b = stepBtns[at].getBoundingClientRect(), t = track.getBoundingClientRect();
      dot.style.opacity = '1';
      dot.style.transform = 'translate(' + (b.left - t.left + 6) + 'px,' + (b.top - t.top - 5) + 'px)';
    }

    function render() {
      stepBtns.forEach(function (b, i) {
        b.classList.toggle('on', i === at);
        b.classList.toggle('done', at >= 0 && i < at);
        if (i === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
      info.textContent = '';
      if (at < 0) {
        info.appendChild(h('p', { class: 'pp-say', text: 'Indexing happens once, ahead of time. Answering happens every time a user asks.' }));
      } else {
        var f = FLAT[at];
        info.appendChild(h('p', { class: 'pp-where', text: 'Step ' + (at + 1) + ' of ' + FLAT.length + ' · ' + LANES[f.lane].name }));
        info.appendChild(h('p', { class: 'pp-say' }, [h('b', { text: f.s.n + ': ' }), f.s.say]));
        info.appendChild(h('p', { class: 'pp-carry' }, ['Passed along: ', h('b', { text: f.s.carry })]));
      }
      prevBtn.setAttribute('aria-disabled', at <= 0 ? 'true' : 'false');
      nextBtn.setAttribute('aria-disabled', at >= FLAT.length - 1 ? 'true' : 'false');
      placeDot();
    }

    function go(i) { at = Math.max(0, Math.min(FLAT.length - 1, i)); render(); }
    function stop() { if (timer) { clearInterval(timer); timer = 0; } playBtn.textContent = 'Play'; }

    prevBtn.addEventListener('click', function () { stop(); if (at > 0) go(at - 1); });
    nextBtn.addEventListener('click', function () { stop(); if (at < FLAT.length - 1) go(at + 1); });
    playBtn.addEventListener('click', function () {
      if (timer) { stop(); return; }
      if (V.reducedMotion()) { go(FLAT.length - 1); return; } // no animation: show the end; Prev/Next still step
      if (at >= FLAT.length - 1) at = -1;
      playBtn.textContent = 'Pause';
      go(at + 1);
      timer = setInterval(function () {
        if (at >= FLAT.length - 1) { stop(); return; }
        go(at + 1);
        if (at >= FLAT.length - 1) stop();
      }, 1600);
    });

    render();
    // web fonts arriving late change the step widths, so re-place the dot then too
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeDot);
    return {
      resize: function () { placeDot(); } // steps wrap differently at a new width, so move the dot with them
    };
  });
})();
