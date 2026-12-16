/* #reindexing: "Index simulator" and "Blue-green model change".
   The documents are made up. Hashes are real (FNV-1a over the text, first 6 hex
   characters), so changing even one character changes the hash. Each sentence is one
   chunk, to keep the picture small. */
(function () {
  'use strict';
  var V = window.RAGViz;
  if (!V) return;
  var h = V.h;

  // Each document has two versions; "Edit" switches between them.
  var LIBRARY = [
    { id: 'doc-1', name: 'hbm_notes.md', versions: [
      'HBM stacks DRAM dies on top of each other. It sits right next to the GPU. This gives very high bandwidth.',
      'HBM stacks DRAM dies on top of each other. It sits right next to the GPU on the same package. This gives very high bandwidth.'] },
    { id: 'doc-2', name: 'hbf_notes.md', versions: [
      'HBF stacks flash dies like HBM. Flash wears out after many writes. It suits read-mostly data such as model weights.',
      'HBF stacks flash dies like HBM. Flash wears out after a limited number of writes. It suits read-mostly data such as model weights. Keep the KV cache in HBM.'] },
    { id: 'doc-3', name: 'dram_basics.md', versions: [
      'DRAM stores each bit in a tiny capacitor. The charge leaks, so it must be refreshed.',
      'DRAM stores each bit in a tiny capacitor. The charge leaks away, so it must be refreshed many times a second.'] },
    { id: 'doc-4', name: 'ssd_notes.md', versions: [
      'SSDs store data on NAND flash. They keep it without power.',
      'SSDs store data on NAND flash. They keep it without power and wear out slowly.'] },
    { id: 'doc-5', name: 'diskann.md', versions: [
      'DiskANN keeps most of its index on SSD. Only a small part stays in RAM.',
      'DiskANN keeps most of its graph index on SSD. Only a small part stays in RAM.'] }
  ];
  var START_DOCS = 3;

  function fnv(str) {
    var x = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      x ^= str.charCodeAt(i);
      x = Math.imul(x, 0x01000193) >>> 0;
    }
    return ('00000000' + x.toString(16)).slice(-8).slice(0, 6);
  }
  function sentences(text) {
    return (text.match(/[^.!?]+[.!?]+/g) || [text]).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  V.register('reindex', function (body) {
    var sources, indexed, rows, nextLib, handleDeletes = true, logLines = [], stats = null;

    body.appendChild(h('p', { class: 'viz-lead', text:
      'Change the source documents and watch the sync job update the vector database. It compares each ' +
      'document’s hash with the one stored at the last sync, and only re-embeds what changed.' }));

    var addBtn = h('button', { type: 'button', class: 'viz-btn', text: '+ Add a document' });
    var syncBtn = h('button', { type: 'button', class: 'viz-btn', text: 'Run sync with no changes' });
    var resetBtn = h('button', { type: 'button', class: 'viz-btn', text: 'Reset' });
    var delId = V.uid('ri-del');
    var delBox = h('input', { type: 'checkbox', id: delId, checked: true });
    body.appendChild(h('div', { class: 'viz-row' }, [addBtn, syncBtn, resetBtn]));
    body.appendChild(h('label', { class: 'ri-check', for: delId }, [delBox, h('span', { text: 'Sync job handles deleted documents' })]));

    var srcList = h('ul', { class: 'ri-src', 'aria-label': 'Source documents' });
    var dbList = h('ol', { class: 'ri-db', 'aria-label': 'Chunks in the vector database' });
    var dbHead = h('p', { class: 'sub' });
    body.appendChild(h('div', { class: 'ri-cols' }, [
      h('div', null, [h('h5', { text: 'Source documents' }), h('p', { class: 'sub', text: 'What exists right now' }), srcList]),
      h('div', null, [h('h5', { text: 'Vector database' }), dbHead, dbList])
    ]));
    var logBox = h('div', { class: 'ri-log', 'aria-live': 'polite', tabindex: '-1' });
    body.appendChild(logBox);

    function reset() {
      sources = LIBRARY.slice(0, START_DOCS).map(function (d) { return { lib: d, v: 0 }; });
      nextLib = START_DOCS;
      indexed = {};
      rows = [];
      logLines = [];
      sync(true);
      rows.forEach(function (r) { r.status = 'kept'; });
      logLines = [{ kind: 'info', text: 'Starting point: 3 documents, already chunked, embedded and stored with their doc_id and hash.' }];
      stats = null;
      render();
    }

    function chunksFor(src, hash) {
      return sentences(src.lib.versions[src.v]).map(function (t, i) {
        return { cid: src.lib.id + '#' + i, doc: src.lib.id, hash: hash, text: t, status: 'new' };
      });
    }

    /* Compare every document's current hash with what was indexed, and update the rows. */
    function sync(quiet) {
      // finish the previous sync's animation: drop removed rows, settle new ones
      rows = rows.filter(function (r) { return r.status !== 'removed'; });
      rows.forEach(function (r) { if (r.status === 'new') r.status = 'kept'; });
      logLines = [];
      var embedded = 0, total = 0;
      var present = {};
      sources.forEach(function (src) {
        var id = src.lib.id, hash = fnv(src.lib.versions[src.v]);
        present[id] = true;
        var fresh = chunksFor(src, hash);
        total += fresh.length;
        if (!indexed[id]) {
          rows = rows.concat(fresh);
          embedded += fresh.length;
          logLines.push({ kind: 'new', text: id + ' is new (hash ' + hash + '): chunk, embed and insert ' + fresh.length + ' chunks.' });
        } else if (indexed[id] !== hash) {
          var old = 0;
          rows.forEach(function (r) { if (r.doc === id) { r.status = 'removed'; old++; } });
          rows = rows.concat(fresh);
          embedded += fresh.length;
          logLines.push({ kind: 'changed', text: id + ' changed (hash ' + indexed[id] + ' → ' + hash + '): delete its ' + old +
            ' old chunks, insert ' + fresh.length + ' new ones.' });
        } else {
          logLines.push({ kind: 'skip', text: id + ' unchanged (hash ' + hash + '): skipped, nothing re-embedded.' });
        }
        indexed[id] = hash;
      });
      Object.keys(indexed).forEach(function (id) {
        if (present[id]) return;
        if (handleDeletes) {
          var n = 0;
          rows.forEach(function (r) { if (r.doc === id) { r.status = 'removed'; n++; } });
          delete indexed[id];
          logLines.push({ kind: 'deleted', text: id + ' no longer exists: delete its ' + n + ' chunks.' });
        } else {
          rows.forEach(function (r) { if (r.doc === id) r.status = 'stale'; });
          logLines.push({ kind: 'stale', text: id + ' was deleted, but this sync job doesn’t handle deletes: its chunks stay ' +
            'searchable, and answers can still come from a document that no longer exists.' });
        }
      });
      // keep rows grouped by document, old before new
      var order = { removed: 0, stale: 1, kept: 1, new: 2 };
      rows.sort(function (a, b) {
        return a.doc.localeCompare(b.doc) || order[a.status] - order[b.status] || a.cid.localeCompare(b.cid);
      });
      if (!quiet) stats = { embedded: embedded, total: total };
    }

    /* Apply a change, sync, redraw. The lists are rebuilt, so put keyboard focus back on
       the same button if it still exists, otherwise on the sync log. */
    function act(fn, focusLabel) {
      var hadFocus = body.contains(document.activeElement);
      fn();
      sync(false);
      render();
      if (!hadFocus) return;
      var again = focusLabel && srcList.querySelector('[aria-label="' + focusLabel + '"]');
      if (again) again.focus();
      else if (focusLabel !== null) logBox.focus();
    }

    function render() {
      srcList.textContent = '';
      sources.forEach(function (src, i) {
        var text = src.lib.versions[src.v];
        srcList.appendChild(h('li', { class: 'ri-doc' }, [
          h('div', { class: 'ri-doc-h' }, [
            h('b', { text: src.lib.id }), h('span', { text: src.lib.name }),
            h('code', { text: 'hash ' + fnv(text) })
          ]),
          h('p', { text: text }),
          h('div', { class: 'ri-doc-a' }, [
            h('button', { type: 'button', class: 'viz-btn', text: 'Edit', 'aria-label': 'Edit ' + src.lib.id,
              onclick: function () { act(function () { src.v = 1 - src.v; }, 'Edit ' + src.lib.id); } }),
            h('button', { type: 'button', class: 'viz-btn', text: 'Delete', 'aria-label': 'Delete ' + src.lib.id,
              onclick: function () { act(function () { sources.splice(i, 1); }, ''); } })
          ])
        ]));
      });
      if (!sources.length) srcList.appendChild(h('li', { class: 'ri-empty', text: 'No documents left.' }));

      dbList.textContent = '';
      var live = 0;
      rows.forEach(function (r) {
        if (r.status !== 'removed') live++;
        var badge = { new: 'inserted', removed: 'deleted', stale: 'stale' }[r.status];
        dbList.appendChild(h('li', { class: 'ri-row ' + r.status }, [
          h('span', { class: 'cid', text: r.cid }),
          h('code', { text: r.hash }),
          badge ? h('span', { class: 'ri-badge ' + r.status, text: badge }) : null,
          h('span', { class: 'txt', text: r.text })
        ]));
      });
      dbHead.textContent = live + ' searchable chunks. Each stores its vector, text, doc_id and hash.';

      logBox.textContent = '';
      var ul = h('ul');
      logLines.forEach(function (l) { ul.appendChild(h('li', { class: 'ri-l ' + l.kind, text: l.text })); });
      logBox.appendChild(h('p', { class: 'ri-log-h', text: 'Last sync' }));
      logBox.appendChild(ul);
      if (stats) {
        logBox.appendChild(h('p', { class: 'ri-cost' }, [
          'Embedding calls: ', h('b', { text: String(stats.embedded) }),
          ' (a full rebuild would need ' + stats.total + ').'
        ]));
      }
      var more = nextLib < LIBRARY.length;
      addBtn.setAttribute('aria-disabled', more ? 'false' : 'true');
      addBtn.textContent = more ? '+ Add ' + LIBRARY[nextLib].id : 'No more documents to add';
    }

    addBtn.addEventListener('click', function () {
      if (nextLib >= LIBRARY.length) return;
      act(function () { sources.push({ lib: LIBRARY[nextLib], v: 0 }); nextLib++; }, null);
    });
    syncBtn.addEventListener('click', function () { act(function () {}, null); });
    resetBtn.addEventListener('click', reset);
    delBox.addEventListener('change', function () { handleDeletes = delBox.checked; });

    reset();
    return {};
  });

  /* ---------- Blue-green switch for a new embedding model ---------- */
  var STAGES = [
    'The blue index, built with embedding model v1, serves every search.',
    'Build a green index alongside it with model v2. Every chunk is re-embedded, because v1 and v2 vectors can’t be compared. Users still search blue.',
    'Test green on your evaluation set before trusting it. Illustrative numbers: Recall@5 0.78 on blue, 0.86 on green.',
    'Switch traffic to green in one step. There is no downtime: one index was serving the whole time.',
    'Delete the old blue index to free its memory and storage.'
  ];

  V.register('bluegreen', function (body) {
    var stage = 0, timer = 0;

    body.appendChild(h('p', { class: 'viz-lead', text:
      'Changing the embedding model means re-embedding everything. Step through the blue-green switch.' }));

    var nextBtn = h('button', { type: 'button', class: 'viz-btn primary', text: 'Next stage' });
    var playBtn = h('button', { type: 'button', class: 'viz-btn', text: 'Play' });
    var resetBtn = h('button', { type: 'button', class: 'viz-btn', text: 'Start over' });
    body.appendChild(h('div', { class: 'viz-row' }, [nextBtn, playBtn, resetBtn]));

    var stageLabel = h('p', { class: 'bg-stage' });
    body.appendChild(stageLabel);

    // The users pill and its arrow slide together from above blue to above green.
    var link = h('div', { class: 'bg-link', 'aria-hidden': 'true' }, [
      h('div', { class: 'bg-users', text: 'Users' }),
      h('div', { class: 'bg-arrow' }, [h('span', { text: '↓ searches' })])
    ]);
    var blue = h('div', { class: 'bg-ix blue' });
    var green = h('div', { class: 'bg-ix green' });
    var bar = h('i');
    body.appendChild(h('div', { class: 'bg-scene' }, [
      h('div', { class: 'bg-track' }, [link]),
      h('div', { class: 'bg-pair' }, [blue, green])
    ]));
    var status = h('p', { class: 'bg-status', 'aria-live': 'polite' });
    body.appendChild(status);

    function card(el, name, model, state, extra) {
      el.textContent = '';
      el.appendChild(h('h5', { text: name }));
      el.appendChild(h('p', { class: 'm', text: model }));
      el.appendChild(h('p', { class: 'st', text: state }));
      if (extra) el.appendChild(extra);
    }

    function render() {
      var serving = stage >= 3 ? 'green' : 'blue';
      link.classList.toggle('right', serving === 'green');
      stageLabel.textContent = 'Stage ' + stage + ' of ' + (STAGES.length - 1);
      status.textContent = STAGES[stage];

      blue.className = 'bg-ix blue' + (serving === 'blue' ? ' serving' : '') + (stage >= 4 ? ' gone' : '');
      card(blue, 'Blue index', 'model v1', stage >= 4 ? 'Deleted' : serving === 'blue' ? 'Serving users' : 'Idle, kept as a fallback');

      green.className = 'bg-ix green' + (serving === 'green' ? ' serving' : '') + (stage === 0 ? ' unbuilt' : '');
      var prog = null;
      if (stage >= 1) {
        prog = h('div', { class: 'bg-prog' }, [bar]);
        // fill on the next frame so the bar animates from empty (shown full at once with reduced motion)
        bar.style.width = stage === 1 && !V.reducedMotion() ? '0%' : '100%';
        if (stage === 1 && !V.reducedMotion()) window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () { bar.style.width = '100%'; });
        });
      }
      card(green, 'Green index', 'model v2',
        stage === 0 ? 'Not built yet' : stage === 1 ? 'Re-embedding every chunk…' : stage === 2 ? 'Built. Testing: Recall@5 0.86' : 'Serving users', prog);

      nextBtn.setAttribute('aria-disabled', stage >= STAGES.length - 1 ? 'true' : 'false');
    }

    function stop() { if (timer) { clearInterval(timer); timer = 0; } playBtn.textContent = 'Play'; }

    nextBtn.addEventListener('click', function () { stop(); if (stage < STAGES.length - 1) { stage++; render(); } });
    resetBtn.addEventListener('click', function () { stop(); stage = 0; render(); });
    playBtn.addEventListener('click', function () {
      if (timer) { stop(); return; }
      if (V.reducedMotion()) { stage = STAGES.length - 1; render(); return; }
      if (stage >= STAGES.length - 1) stage = 0;
      playBtn.textContent = 'Pause';
      stage++;
      render();
      timer = setInterval(function () {
        if (stage >= STAGES.length - 1) { stop(); return; }
        stage++;
        render();
        if (stage >= STAGES.length - 1) stop();
      }, 1800);
    });

    render();
    return {};
  });
})();
