/* #agentic: "Agent trace".
   A step-by-step walk through the example in the text: search, learn it's HBF,
   search again with a better query, answer. The thoughts, search results and
   token counts are written for teaching, not recorded from a real model. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h;

  var QUESTION = 'Which memory did the H3 paper combine with HBM, and what are its write limits?';
  var MAX_STEPS = 5;
  var BUDGET = 4000;   // context budget in tokens, for the bar
  var BASE = 450;      // system prompt + tool descriptions + question

  // step: which loop step the card belongs to. tokens: how much it adds to the context.
  var CARDS = [
    { step: 1, kind: 'think', tokens: 40,
      text: 'The question has two parts. First I need to know which memory the H3 paper combined with HBM. I don’t know that yet, so I’ll search.' },
    { step: 1, kind: 'act', tokens: 20, tool: 'vector_search', arg: 'H3 paper memory architecture' },
    { step: 1, kind: 'observe', tokens: 520, results: [
      ['h3_paper.pdf, p.2', 'H3 is a hybrid design: HBM holds the KV cache, while high-bandwidth flash (HBF) holds the model weights.'],
      ['h3_paper.pdf, p.4', 'HBF stacks flash dies the way HBM stacks DRAM, giving far more capacity per stack.']
    ] },
    { step: 2, kind: 'think', tokens: 45,
      text: 'So the other memory is HBF. The second part asks about its write limits. I couldn’t have written this search before the first one came back.' },
    { step: 2, kind: 'act', tokens: 20, tool: 'vector_search', arg: 'HBF write endurance' },
    { step: 2, kind: 'observe', tokens: 480, results: [
      ['hbf_notes.md', 'Flash cells wear out after a limited number of program/erase cycles, so HBF suits read-mostly data.'],
      ['hbf_notes.md', 'Data that is rewritten often, such as the KV cache, should stay in HBM.']
    ] },
    { step: 3, kind: 'think', tokens: 35,
      text: 'I have both parts, each backed by a source. That’s enough to answer; another search would only add cost.' },
    { step: 3, kind: 'act', tokens: 10, tool: 'answer', arg: null },
    { step: 3, kind: 'answer', tokens: 90,
      text: 'The H3 paper combined HBM with HBF, high-bandwidth flash [h3_paper.pdf, p.2]. HBF’s limit is write endurance: ' +
        'flash cells wear out after a limited number of writes, so HBF holds read-mostly model weights while the often-rewritten ' +
        'KV cache stays in HBM [hbf_notes.md].' }
  ];
  var KIND_LABEL = { think: 'Think', act: 'Act', observe: 'Observe', answer: 'Answer' };

  function tokensAt(pos) {
    var t = BASE;
    for (var i = 0; i < pos; i++) t += CARDS[i].tokens;
    return t;
  }

  function cardEl(c) {
    var kids = [h('span', { class: 'ag-kind', text: KIND_LABEL[c.kind] })];
    if (c.kind === 'act') {
      kids.push(h('code', { class: 'ag-call', text: c.arg === null ? c.tool + '()' : c.tool + '("' + c.arg + '")' }));
      kids.push(h('p', { class: 'ag-sub', text: c.tool === 'answer'
        ? 'Stop searching and write the final answer.'
        : 'Call the search tool with a query the agent wrote itself.' }));
    } else if (c.kind === 'observe') {
      var ul = h('ul', { class: 'ag-res' });
      c.results.forEach(function (r) {
        ul.appendChild(h('li', null, [h('span', { class: 'src', text: r[0] }), ' ' + r[1]]));
      });
      kids.push(ul);
      kids.push(h('p', { class: 'ag-sub', text: 'The results are added to the context: +' + c.tokens + ' tokens.' }));
    } else {
      kids.push(h('p', { text: c.text }));
    }
    return h('li', { class: 'ag-card ' + c.kind }, kids);
  }

  V.register('agent', function (body) {
    var pos = 0;       // number of cards shown
    var timer = 0;

    body.appendChild(h('p', { class: 'viz-lead', text:
      'Step through the agent’s loop. Each step it thinks, acts (calls a tool) and observes the result, ' +
      'then decides whether to go round again.' }));
    body.appendChild(h('p', { class: 'ag-q' }, ['Question: ', h('b', { text: '“' + QUESTION + '”' })]));

    var prevBtn = h('button', { type: 'button', class: 'viz-btn', text: '← Prev' });
    var nextBtn = h('button', { type: 'button', class: 'viz-btn primary', text: 'Next →' });
    var playBtn = h('button', { type: 'button', class: 'viz-btn', text: 'Play' });

    var counter = h('p', { class: 'ag-counter' });
    var barFill = h('i');
    var barText = h('span', { class: 'ag-bartext' });
    body.appendChild(h('div', { class: 'ag-sticky' }, [
      h('div', { class: 'viz-row' }, [prevBtn, nextBtn, playBtn]),
      h('div', { class: 'ag-meters' }, [
        counter,
        h('div', { class: 'ag-ctx' }, [
          barText,
          h('div', { class: 'ag-bar', role: 'presentation' }, [barFill])
        ])
      ])
    ]));

    var trace = h('ol', { class: 'ag-trace', 'aria-label': 'Agent trace' });
    body.appendChild(trace);
    var status = h('p', { class: 'ag-status', 'aria-live': 'polite' });
    body.appendChild(status);

    var cardEls = CARDS.map(cardEl);
    var stepHeads = {};

    function render(scroll) {
      trace.textContent = '';
      var lastStep = 0;
      for (var i = 0; i < pos; i++) {
        var c = CARDS[i];
        if (c.step !== lastStep) {
          if (!stepHeads[c.step]) stepHeads[c.step] = h('li', { class: 'ag-step', text: 'Step ' + c.step });
          trace.appendChild(stepHeads[c.step]);
          lastStep = c.step;
        }
        cardEls[i].classList.toggle('cur', i === pos - 1);
        trace.appendChild(cardEls[i]);
      }
      if (!pos) trace.appendChild(h('li', { class: 'ag-empty', text: 'Press Next to start the loop.' }));

      var cur = pos ? CARDS[pos - 1] : null;
      var tok = tokensAt(pos);
      counter.textContent = '';
      counter.appendChild(document.createTextNode(cur ? 'Step ' : 'Not started · '));
      if (cur) counter.appendChild(h('b', { text: String(cur.step) }));
      counter.appendChild(document.createTextNode((cur ? ' of ' : '') + 'max ' + MAX_STEPS + ' steps'));
      barText.textContent = 'Context: ' + tok.toLocaleString('en') + ' of ' + BUDGET.toLocaleString('en') + ' tokens';
      barFill.style.width = Math.min(100, tok / BUDGET * 100) + '%';

      if (!cur) status.textContent = 'The context starts with the instructions, the tool descriptions and the question (' + BASE + ' tokens).';
      else if (cur.kind === 'answer') status.textContent = 'Done in ' + cur.step + ' of ' + MAX_STEPS + ' allowed steps. ' +
        'Plain RAG would have searched once with the whole question and probably missed the write limits.';
      else if (cur.kind === 'observe') status.textContent = 'Step ' + cur.step + ': the result goes into the context, which grows to ' + tok.toLocaleString('en') + ' tokens.';
      else if (cur.kind === 'act') status.textContent = 'Step ' + cur.step + ': the agent chose a tool and wrote its input.';
      else status.textContent = 'Step ' + cur.step + ': the agent decides what it still needs.';

      prevBtn.setAttribute('aria-disabled', pos <= 0 ? 'true' : 'false');
      nextBtn.setAttribute('aria-disabled', pos >= CARDS.length ? 'true' : 'false');

      if (scroll && cur && cardEls[pos - 1].scrollIntoView) {
        cardEls[pos - 1].scrollIntoView({ block: 'nearest', behavior: V.reducedMotion() ? 'auto' : 'smooth' });
      }
    }

    function stop() {
      if (timer) { clearInterval(timer); timer = 0; }
      playBtn.textContent = 'Play';
    }

    prevBtn.addEventListener('click', function () { stop(); if (pos > 0) { pos--; render(false); } });
    nextBtn.addEventListener('click', function () { stop(); if (pos < CARDS.length) { pos++; render(true); } });
    playBtn.addEventListener('click', function () {
      if (timer) { stop(); return; }
      if (V.reducedMotion()) { pos = CARDS.length; render(false); return; } // no animation: show the whole trace
      if (pos >= CARDS.length) pos = 0;
      playBtn.textContent = 'Pause';
      timer = setInterval(function () {
        if (pos >= CARDS.length) { stop(); return; }
        pos++;
        render(true);
        if (pos >= CARDS.length) stop();
      }, 1500);
      pos++;
      render(true);
    });

    render(false);
    return {};
  });
})();
