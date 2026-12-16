# RAG Pipeline

## In one line
RAG (Retrieval-Augmented Generation) means **finding the relevant pieces of your documents first, then giving them to the LLM** so it answers from them instead of from memory.

---

## Why it matters

An LLM on its own has three problems:

| Problem | What it means |
|---|---|
| **Frozen knowledge** | It only knows what was in its training data, up to a cutoff date. |
| **No private data** | It has never seen my papers, my company's docs, or my logs. |
| **Hallucination** | When it doesn't know, it often makes up a confident-sounding answer. |

### Three ways to give an LLM new knowledge

| Option | Good for | Bad for |
|---|---|---|
| **Fine-tuning** | Teaching style, format, or a skill | Facts that change often; costly to update; can't point to a source |
| **Long context** (paste everything into the prompt) | A few documents | Expensive and slow at scale; models miss things buried in the middle ("lost in the middle") |
| **RAG** | Large or changing knowledge; answers need sources | Only as good as its search step |

> **Mental model:** RAG is an **open-book exam**. The model doesn't memorise the book — it looks up the right pages and answers from them.

---

## How it works

The pipeline has **two phases**.

```
INDEXING (offline, done once / when docs change)
  Documents → Parse → Chunk → Embed → Store (vector DB + metadata)

QUERYING (online, every question)
  Question → (Rewrite) → Embed → Retrieve top-k → Post-process → Generate answer
```

### Phase 1 — Indexing

#### 1. Parsing (loading)
Turning raw files (PDF, HTML, DOCX) into clean text.

- PDFs are the hardest: two-column layouts, tables, equations, figures, headers/footers, page numbers.
- Common tools: `pymupdf`, `pdfplumber`, `unstructured`, layout-aware parsers for tables.
- **Garbage in → garbage out.** If parsing breaks a table into random numbers, no later step can fix it.

#### 2. Chunking
Splitting the text into smaller pieces.

**Why not embed a whole document as one vector?**
1. Embedding models have an input limit (often 512 tokens).
2. One vector for a 20-page paper blurs all its topics together, so it matches nothing well.
3. The LLM's context window is limited, so we want to send only the useful parts.

**The core trade-off:**

| Small chunks | Large chunks |
|---|---|
| Precise matches | Keep more context |
| Lose context ("it improves latency by 30%" — what is *it*?) | Meaning gets diluted; one chunk covers many ideas |
| More chunks to store and search | Use up more of the LLM's context |

**Common strategies** (more in `05-chunking-indexing.md`):
- **Fixed size + overlap** — e.g. 500 tokens with 50 tokens overlap, so a sentence cut at the border still appears whole in one chunk.
- **Recursive** — try to split on paragraphs first, then sentences, then words.
- **Structure-based** — split by headings / sections (works well for papers).
- **Semantic** — split where the topic changes (measured by embedding similarity between sentences).

#### 3. Embedding
An embedding model turns each chunk into a **vector** (a list of numbers, e.g. 384 or 768 of them). Texts with similar meaning get vectors that are close together.

- **Rule:** documents and queries must use the **same embedding model**. Different models create different "spaces", so their vectors can't be compared.
- Changing the embedding model later means **re-embedding everything**.

Details in `02-similarity-search.md`.

#### 4. Storing (indexing)
Each chunk is saved with three things:

| Field | Example | Used for |
|---|---|---|
| Vector | `[0.12, -0.08, ...]` | Similarity search |
| Text | The chunk itself | Sent to the LLM |
| Metadata | paper title, year, section, page | Filtering + citations |

Stored in a vector database (Chroma, Qdrant, pgvector, Milvus) or a library index (FAISS).

---

### Phase 2 — Querying

#### 5. Query processing (optional but common)
Improve the question before searching: fix vague wording, expand abbreviations, or split a complex question into parts. (Details in `04-query-techniques.md`.)

#### 6. Retrieval
Embed the question with the same model, then find the **top-k** most similar chunks.

- **k** is usually 3–10. Too small → may miss the answer. Too large → noise, cost, and the LLM gets distracted.
- Can be vector-only, keyword-only (BM25), or **hybrid** (both). Details in `03-retrieval-techniques.md`.

#### 7. Post-retrieval
Clean up the results before they reach the LLM:
- **Re-ranking** — a stronger model re-orders the candidates (e.g. fetch 30, re-rank, keep 5).
- **Filtering** — drop chunks below a score threshold or not matching metadata.
- **De-duplication** — remove near-identical chunks.
- **Ordering** — put the most relevant chunks at the start or end (LLMs pay less attention to the middle).

#### 8. Generation
Build the prompt and call the LLM. A typical prompt has:

```
System: You answer questions using ONLY the context below.
        Cite the source for each claim as [paper, page].
        If the answer is not in the context, say "I don't know".

Context:
[1] (Paper A, p.4) ...chunk text...
[2] (Paper B, p.7) ...chunk text...

Question: ...
```

Key instructions: **stay grounded** in the context, **cite sources**, and **admit when the answer isn't there**.

---

## Where RAG fails (the 5 failure points)

When a RAG answer is wrong, it is almost always one of these:

| # | Failure | Example | Typical fix |
|---|---|---|---|
| 1 | **Answer not in the data** | Paper missing, or parsing broke the table | Better ingestion / parsing |
| 2 | **Retrieval missed it** | Right chunk exists but isn't in top-k | Hybrid search, query rewriting, better embeddings |
| 3 | **Found but ranked too low** | Right chunk at rank 14, k = 5 | Re-ranking, larger k before re-ranking |
| 4 | **Bad chunk boundaries** | Answer split across two chunks | Overlap, structure-based or parent-child chunking |
| 5 | **LLM misuses the context** | Ignores the chunk, misreads it, or adds its own "knowledge" | Better prompt, fewer/cleaner chunks, stronger model |

> **Key insight:** almost every "advanced RAG" technique is a fix for one of these five. When learning a new technique, ask: *which failure does this fix?*

**Debugging order:** first check retrieval (was the right chunk in the results?), then check generation (did the LLM use it correctly?). Never tune the prompt if retrieval is the real problem.

---

## Trade-offs

- **Latency:** every query does an embedding + search + LLM call. Re-ranking and query rewriting add more steps.
- **Cost:** more chunks in the prompt = more tokens = more money.
- **Freshness:** RAG is easy to update (just re-index the changed docs), unlike fine-tuning.
- **When *not* to use RAG:**
  - The whole knowledge fits easily in the context window → just paste it in.
  - You need to change *behaviour or style*, not add facts → fine-tuning.
  - The answer needs exact calculation over structured data → query a database / use SQL instead.

---

## Example (from my paper research assistant)

**Question:** *"What is the write endurance of PCM compared to DRAM?"*

1. **Indexing:** 10 memory-architecture papers → parsed with `pymupdf` → split by section into ~500-token chunks → embedded with `bge-small` → stored in Chroma with `{paper, year, section, page}`.
2. **Retrieval:** query embedded → top-5 chunks returned, mostly from the "PCM background" sections.
3. **Generation:** LLM answers with the numbers from those chunks and cites `[Paper, page]`.
4. **Possible failure:** if the endurance numbers were inside a table that parsing broke → failure #1. Fix: a table-aware parser.

_(Replace with a real example once I run it.)_

---

## My notes / Doubts

-
-

---

## Interview questions

- **Q: What is RAG and why use it instead of fine-tuning?**
  A: RAG retrieves relevant document chunks at query time and passes them to the LLM as context. It's better than fine-tuning for adding facts because it's easy to update, can cite sources, and reduces hallucination. Fine-tuning is better for changing style or teaching a skill.

- **Q: Walk me through a RAG pipeline.**
  A: Indexing: parse → chunk → embed → store with metadata. Querying: embed the question → retrieve top-k → (re-rank/filter) → build a prompt with the context → LLM generates a grounded, cited answer.

- **Q: How do you choose chunk size?**
  A: It's a trade-off: small chunks are precise but lose context; large chunks keep context but dilute meaning and cost more tokens. I start around 300–500 tokens with some overlap, prefer structure-based splits for documents with sections, and tune it by measuring retrieval quality on a test set.

- **Q: Your RAG system gives a wrong answer. How do you debug it?**
  A: First check retrieval — was the correct chunk in the results? If not, it's a data, parsing, chunking or search problem. If it was retrieved but the answer is still wrong, it's a generation problem — prompt, context order, too much noise, or the model. I go through the 5 failure points in order.

- **Q: Why must the query and documents use the same embedding model?**
  A: Each model maps text into its own vector space. Vectors from different models aren't comparable, so similarity scores would be meaningless.

- **Q: When would you not use RAG?**
  A: When all the knowledge fits in the context window, when you need to change behaviour rather than add facts, or when the task needs exact computation over structured data (use SQL/tools instead).