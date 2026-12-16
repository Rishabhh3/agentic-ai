/* #chunking: "Chunking playground".
   Split editable text by fixed size, by sentence or by paragraph, with overlap.
   Token counts are a rough estimate (words x 1.3), not a real tokenizer. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h;

  var SAMPLE = [
    'Computer memory comes in many types, and each one trades speed against cost and capacity. The fastest memory sits closest to the processor. The slowest memory holds the most data for the least money. This trade-off shapes how every modern computer is built, from phones to the servers that run AI models.',
    'Memory is either volatile or non-volatile. Volatile memory, such as DRAM and SRAM, needs power to keep its contents. Switch the machine off and everything in it is gone. That is why unsaved work disappears when a laptop battery suddenly runs flat. SRAM is built from several transistors per bit, which makes it very fast but expensive, so it is used for small caches inside the processor. DRAM stores each bit as a charge in a tiny capacitor. The charge leaks away, so DRAM must be refreshed many times a second, but it is much cheaper per bit than SRAM, which is why it is used for main memory. Non-volatile memory keeps its data without power. Flash memory is the most common example. It is found in SSDs, phones and USB drives. Flash is slower than DRAM, and each cell can only be written a limited number of times before it wears out. Engineers spread writes evenly across the chip to make it last longer. Older non-volatile types include ROM, which is written once at the factory, and EEPROM, which can be rewritten slowly. Newer types try to combine the speed of DRAM with the persistence of flash, but none has fully replaced either.',
    'High-bandwidth memory, or HBM, stacks several DRAM dies on top of each other and places the stack right next to the processor. Thousands of short connections let it move data far faster than ordinary memory modules. This is why GPUs for AI training use it. The downside is cost and limited capacity.',
    'The same trade-offs appear in vector databases. Indexes that live entirely in RAM are fast but expensive at large scale. Designs like DiskANN keep most of the index on SSD and only a small part in memory, accepting slightly slower searches for much lower cost.'
  ].join('\n\n');

  var TOKENS_PER_WORD = 1.3;
  var LIMIT = 256;                                     // all-MiniLM-L6-v2 reads about 256 tokens
  var LIMIT_WORDS = Math.floor(LIMIT / TOKENS_PER_WORD); // words that fit before the cut-off
  var COLORS = ['#ff8fa3', '#b9a3d6', '#f3b38a', '#e9dcef'];
  var MAX_CHARS = 20000;

  function tokens(words) { return Math.round(words * TOKENS_PER_WORD); }

  /* Turn text into one list of words, plus sentence and paragraph ranges over it.
     A range [start, end) means words[start] up to (not including) words[end]. */
  function parse(text) {
    var words = [], sentences = [], paragraphs = [];
    text.split(/\n\s*\n/).forEach(function (para) {
      para = para.trim();
      if (!para) return;
      var pStart = words.length;
      var parts = para.match(/[^.!?]+(?:[.!?]+["'”’)\]]*|$)/g) || [para];
      parts.forEach(function (sent) {
        var ws = sent.trim().split(/\s+/).filter(Boolean);
        if (!ws.length) return;
        var st = words.length;
        Array.prototype.push.apply(words, ws);
        sentences.push([st, words.length]);
      });
      if (words.length > pStart) paragraphs.push([pStart, words.length]);
    });
    return { words: words, sentences: sentences, paragraphs: paragraphs };
  }

  function chunkFixed(n, size, overlap) {
    var out = [], step = Math.max(1, size - overlap);
    for (var st = 0; st < n; st += step) {
      var en = Math.min(n, st + size);
      out.push([st, en]);
      if (en === n) break;
    }
    return out;
  }

  /* Pack whole sentences until adding the next one would pass `size` words.
     The next chunk starts `overlap` sentences back, so those sentences repeat. */
  function chunkSentences(sents, size, overlap) {
    var out = [], i = 0;
    while (i < sents.length) {
      var st = sents[i][0], en = sents[i][1], j = i + 1;
      while (j < sents.length && sents[j][1] - st <= size) { en = sents[j][1]; j++; }
      out.push([st, en]);
      if (j >= sents.length) break;
      i = Math.max(i + 1, j - overlap);
    }
    return out;
  }

  V.register('chunking', function (body) {
    var state = { method: 'fixed', size: 80, overlapWords: 15, overlapSents: 1 };
    var ids = { text: V.uid('ck-text'), size: V.uid('ck-size'), ov: V.uid('ck-ov'), ovNote: V.uid('ck-ovn'), m: V.uid('ck-m') };

    body.appendChild(h('p', { class: 'viz-lead', text:
      'Edit the text or paste your own, then change the method and sliders. Each coloured block is one chunk. ' +
      'Highlighted words at the start of a chunk are the overlap repeated from the chunk before.' }));

    // Text box
    var ta = h('textarea', { id: ids.text, class: 'ck-text', rows: 7, maxlength: MAX_CHARS, spellcheck: 'false' });
    ta.value = SAMPLE;
    body.appendChild(h('label', { class: 'viz-label', for: ids.text, text: 'Document text' }));
    body.appendChild(ta);
    var resetBtn = h('button', { type: 'button', class: 'viz-btn', text: 'Reset sample text' });
    var wordInfo = h('span', { class: 'viz-note' });
    body.appendChild(h('div', { class: 'ck-textbar' }, [wordInfo, resetBtn]));

    // Method
    body.appendChild(h('span', { class: 'viz-label', id: ids.m, text: 'Method' }));
    var methods = [['fixed', 'Fixed size'], ['sentence', 'By sentence'], ['paragraph', 'By paragraph']];
    var methodRow = h('div', { class: 'viz-row', role: 'group', 'aria-labelledby': ids.m });
    var methodBtns = methods.map(function (m) {
      var b = h('button', { type: 'button', class: 'viz-btn', 'aria-pressed': 'false', text: m[1],
        onclick: function () { state.method = m[0]; syncControls(); schedule(); } });
      methodRow.appendChild(b);
      return b;
    });
    body.appendChild(methodRow);

    // Sliders
    var sizeIn = h('input', { type: 'range', id: ids.size, min: 20, max: 300, step: 10 });
    var ovIn = h('input', { type: 'range', id: ids.ov, 'aria-describedby': ids.ovNote });
    var sizeLabel = h('label', { for: ids.size });
    var ovLabel = h('label', { for: ids.ov });
    var sizeNote = h('p', { class: 'viz-note' });
    var ovNote = h('p', { class: 'viz-note', id: ids.ovNote });
    body.appendChild(h('div', { class: 'ck-grid' }, [
      h('div', { class: 'viz-field' }, [sizeLabel, sizeIn, sizeNote]),
      h('div', { class: 'viz-field' }, [ovLabel, ovIn, ovNote])
    ]));

    // Output
    var summary = h('p', { class: 'ck-sum', 'aria-live': 'polite' });
    var strip = h('div', { class: 'ck-strip', 'aria-hidden': 'true' });
    var key = h('div', { class: 'ck-key', 'aria-hidden': 'true' }, [
      h('span', null, [h('i', { class: 't' }), 'one chunk (alternating rows)']),
      h('span', null, [h('i'), 'overlap']),
      h('span', null, [h('i', { class: 'x' }), 'over ' + LIMIT + ' tokens'])
    ]);
    var list = h('div', { class: 'ck-list', tabindex: '0', role: 'region', 'aria-label': 'Chunks' });
    body.appendChild(summary);
    body.appendChild(strip);
    body.appendChild(key);
    body.appendChild(list);
    body.appendChild(h('p', { class: 'viz-note', text:
      'Token counts are rough: words × 1.3. Real tokenizers count differently. ' +
      'The ' + LIMIT + '-token limit is the one mentioned above for all-MiniLM-L6-v2.' }));

    function syncControls() {
      methodBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', methods[i][0] === state.method ? 'true' : 'false'); });
      var para = state.method === 'paragraph';
      var sent = state.method === 'sentence';
      sizeIn.value = state.size;
      sizeIn.disabled = para;
      ovIn.disabled = para;
      if (sent) {
        ovIn.min = 0; ovIn.max = 3; ovIn.step = 1;
        ovIn.value = state.overlapSents;
      } else {
        var maxOv = Math.floor(state.size / 2);
        state.overlapWords = Math.min(state.overlapWords, maxOv);
        ovIn.min = 0; ovIn.max = maxOv; ovIn.step = 5;
        ovIn.value = state.overlapWords;
      }
      sizeLabel.textContent = '';
      ovLabel.textContent = '';
      if (para) {
        sizeLabel.appendChild(document.createTextNode('Chunk size: '));
        sizeLabel.appendChild(h('b', { text: 'one paragraph' }));
        sizeNote.textContent = 'Not used: each paragraph becomes one chunk, however long it is.';
        ovLabel.appendChild(document.createTextNode('Overlap: '));
        ovLabel.appendChild(h('b', { text: 'none' }));
        ovNote.textContent = 'Not used: paragraphs don’t overlap.';
      } else {
        sizeLabel.appendChild(document.createTextNode(sent ? 'Max chunk size: ' : 'Chunk size: '));
        sizeLabel.appendChild(h('b', { text: state.size + ' words' }));
        sizeLabel.appendChild(document.createTextNode(' (~' + tokens(state.size) + ' tokens)'));
        sizeNote.textContent = sent
          ? 'Whole sentences are added until the next one would go past this size.'
          : 'Cuts every ' + state.size + ' words, even in the middle of a sentence.';
        ovLabel.appendChild(document.createTextNode('Overlap: '));
        if (sent) {
          ovLabel.appendChild(h('b', { text: state.overlapSents + (state.overlapSents === 1 ? ' sentence' : ' sentences') }));
          ovNote.textContent = 'The last sentences of one chunk are repeated at the start of the next.';
        } else {
          ovLabel.appendChild(h('b', { text: state.overlapWords + ' words' }));
          ovNote.textContent = 'Up to half the chunk size. The next chunk starts this many words early.';
        }
      }
    }

    function chunkCard(words, range, prev, k) {
      var st = range[0], en = range[1], n = en - st, tk = tokens(n);
      var ovEnd = prev && st < prev[1] ? Math.min(prev[1], en) : st;
      var cutAt = st + LIMIT_WORDS;
      var over = tk > LIMIT;
      var p = h('p');
      var run = [], runCls = null;
      function flush() {
        if (!run.length) return;
        var txt = run.join(' ');
        if (runCls === 'ov') p.appendChild(h('mark', { text: txt }));
        else if (runCls === 'cut') p.appendChild(h('span', { class: 'cut', text: txt }));
        else if (runCls === 'ov cut') p.appendChild(h('mark', null, [h('span', { class: 'cut', text: txt })]));
        else p.appendChild(document.createTextNode(txt));
        run = [];
      }
      for (var w = st; w < en; w++) {
        var cls = (w < ovEnd ? 'ov' : '') + (over && w >= cutAt ? (w < ovEnd ? ' cut' : 'cut') : '');
        cls = cls || null;
        if (cls !== runCls) {
          flush();
          if (p.childNodes.length) p.appendChild(document.createTextNode(' '));
          runCls = cls;
        }
        run.push(words[w]);
      }
      flush();
      var head = h('header', null, [
        h('b', { text: 'Chunk ' + (k + 1) }),
        h('span', { text: n + ' words' }),
        h('span', { text: '~' + tk + ' tokens' }),
        ovEnd > st ? h('span', { text: (ovEnd - st) + ' words of overlap' }) : null
      ]);
      var card = h('article', { class: 'ck-card', style: 'border-left-color:' + COLORS[k % COLORS.length] }, [head, p]);
      if (over) {
        card.appendChild(h('p', { class: 'ck-warn', text:
          '⚠ ~' + tk + ' tokens: all-MiniLM-L6-v2 would cut this off after about ' + LIMIT +
          ' tokens. The crossed-out words never make it into the vector.' }));
      }
      return card;
    }

    function render() {
      var text = ta.value.slice(0, MAX_CHARS);
      var doc = parse(text);
      var n = doc.words.length;
      wordInfo.textContent = n + ' words, ~' + tokens(n) + ' tokens in total';

      var ranges;
      if (!n) ranges = [];
      else if (state.method === 'sentence') ranges = chunkSentences(doc.sentences, state.size, state.overlapSents);
      else if (state.method === 'paragraph') ranges = doc.paragraphs.slice();
      else ranges = chunkFixed(n, state.size, state.overlapWords);

      strip.textContent = '';
      list.textContent = '';
      if (!ranges.length) {
        summary.textContent = 'Type or paste some text to see it chunked.';
        return;
      }

      var lanes = [h('div', { class: 'ck-lane' }), h('div', { class: 'ck-lane' }), h('div', { class: 'ck-lane ov' })];
      var sizes = [], overCount = 0;
      ranges.forEach(function (r, k) {
        var tk = tokens(r[1] - r[0]);
        sizes.push(tk);
        if (tk > LIMIT) overCount++;
        lanes[k % 2].appendChild(h('div', { class: 'ck-seg' + (tk > LIMIT ? ' over' : ''),
          style: 'left:' + (r[0] / n * 100) + '%;width:' + ((r[1] - r[0]) / n * 100) + '%;background-color:' + COLORS[k % COLORS.length] }));
        var prev = ranges[k - 1];
        if (prev && r[0] < prev[1]) {
          var e = Math.min(prev[1], r[1]);
          lanes[2].appendChild(h('div', { class: 'ck-seg', style: 'left:' + (r[0] / n * 100) + '%;width:' + ((e - r[0]) / n * 100) + '%' }));
        }
        list.appendChild(chunkCard(doc.words, r, prev, k));
      });
      lanes.forEach(function (l) { strip.appendChild(l); });

      summary.textContent = '';
      summary.appendChild(h('b', { text: ranges.length + (ranges.length === 1 ? ' chunk' : ' chunks') }));
      summary.appendChild(document.createTextNode(' · smallest ~' + Math.min.apply(null, sizes) +
        ' tokens · largest ~' + Math.max.apply(null, sizes) + ' tokens · '));
      summary.appendChild(overCount
        ? h('span', { class: 'bad', text: overCount + ' over the ' + LIMIT + '-token limit' })
        : document.createTextNode('all within ' + LIMIT + ' tokens'));
    }

    var queued = false;
    function schedule() {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(function () { queued = false; render(); });
    }

    var typingTimer = 0;
    ta.addEventListener('input', function () {
      clearTimeout(typingTimer);
      typingTimer = setTimeout(schedule, 150);
    });
    resetBtn.addEventListener('click', function () { ta.value = SAMPLE; schedule(); });
    sizeIn.addEventListener('input', function () {
      state.size = Number(sizeIn.value);
      syncControls();
      schedule();
    });
    ovIn.addEventListener('input', function () {
      if (state.method === 'sentence') state.overlapSents = Number(ovIn.value);
      else state.overlapWords = Number(ovIn.value);
      syncControls();
      schedule();
    });

    syncControls();
    render();
    // Layout is all percentages and wrapping text, so a width change needs no redraw.
    return {};
  });
})();
