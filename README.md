# Agentic AI Notes

My structured notes for preparing for **AI Engineer / Agentic AI Engineer** roles.
Theory is written in my own words, with small experiments to back it up.

---

## How to use this repo

- Each topic has its own `.md` file. Every file follows the same template (see below).
- `interview-questions.md` collects likely interview questions with my short answers. Add 2–3 after every topic.
- `experiments/` holds small notebooks that test the theory with real numbers.
- Tick the checkbox in the roadmap when a topic is **written + revised + has at least one experiment or example**.

---

## Roadmap

### 1. RAG (Retrieval-Augmented Generation) — `01-rag/`

- [ ] [01 – RAG pipeline](01-rag/01-pipeline.md) — why RAG, stages, where it fails
- [ ] [02 – Similarity search](01-rag/02-similarity-search.md) — embeddings, cosine/dot/L2, exact vs ANN, IVF, HNSW, PQ
- [ ] [03 – Retrieval techniques](01-rag/03-retrieval-techniques.md) — BM25, dense, hybrid + RRF, re-ranking, MMR, metadata filters
- [ ] [04 – Query techniques](01-rag/04-query-techniques.md) — query rewriting, multi-query, HyDE, question decomposition
- [ ] [05 – Chunking & indexing](01-rag/05-chunking-indexing.md) — chunk strategies, parent-child, summary indexes
- [ ] [06 – RAG evaluation](01-rag/06-evaluation.md) — recall@k, MRR, nDCG, faithfulness, answer relevance
- [ ] [07 – Advanced RAG](01-rag/07-advanced-rag.md) — GraphRAG, agentic RAG, RAG vs long context vs fine-tuning

### 2. Agents — `02-agents/`

- [ ] LLM basics — tool / function calling, structured (JSON) output, tokens, cost
- [ ] The agent loop — ReAct (think → act → observe), when to stop
- [ ] Planning — plan-then-execute, task breakdown, reflection / self-correction
- [ ] Memory — short-term (context), long-term (stores), summarising history
- [ ] Multi-agent systems — supervisor / worker, handoffs, when _not_ to use them
- [ ] MCP (Model Context Protocol) — connecting agents to tools and data
- [ ] Frameworks — LangGraph (state, nodes, edges), and how to build without a framework
- [ ] Failure modes — loops, wrong tool calls, hallucinated arguments

### 3. Evaluation — `03-evaluation/`

- [ ] Building a test set — golden questions, edge cases
- [ ] LLM-as-judge — how it works, its biases, how to check it
- [ ] Agent evaluation — task success, tool-call accuracy, trajectory checks
- [ ] Regression testing — catching quality drops when prompts or models change

### 4. Production — `04-production/`

- [ ] Tracing & observability — logging every step, tool call and token
- [ ] Cost & latency — caching, smaller models, streaming, batching
- [ ] Reliability — retries, timeouts, fallbacks
- [ ] Safety & guardrails — prompt injection, input/output checks, permission limits
- [ ] Deployment — serving an agent as an API (FastAPI + Docker)

---

## Experiments

| Experiment                        | Question it answers                                                               | Status      |
| --------------------------------- | --------------------------------------------------------------------------------- | ----------- |
| `experiments/flat_vs_hnsw.ipynb`  | How much speed do I gain and how much recall do I lose with HNSW vs exact search? | Not started |
| `experiments/chunk_size.ipynb`    | Which chunk size gives the best retrieval on my paper set?                        | Not started |
| `experiments/hybrid_search.ipynb` | Does BM25 + vector (RRF) beat vector-only search?                                 | Not started |
| `experiments/reranking.ipynb`     | How much does a cross-encoder re-ranker improve top-5 results?                    | Not started |

---

## My projects (where this theory is used)

| Project                     | What it shows                                                               | Link       |
| --------------------------- | --------------------------------------------------------------------------- | ---------- |
| Paper Research Assistant    | RAG over memory / computer-architecture papers, knowledge graph, evaluation | _add link_ |
| On-call (AI SRE) Agent      | Agent that investigates planted failures in a Dockerised app using tools    | _add link_ |
| AML Investigation Assistant | ML model (LightGBM) + agent for anti-money-laundering cases                 | _add link_ |

---

## Note template

Copy this into every new topic file:

```markdown
# Topic name

## In one line

What this is, in one simple sentence.

## Why it matters

Which problem it solves.

## How it works

Main explanation, in my own words. Diagrams / tables if helpful.

## Trade-offs

What you gain, what you lose, when not to use it.

## Example

A real example (preferably from my own projects or papers).

## My notes / Doubts

- Things I'm unsure about, to revisit.

## Interview questions

- Q:
  A:
```

---

## Progress log

| Date       | What I did                                                                |
| ---------- | ------------------------------------------------------------------------- |
| 2026-12-16 | Created repo structure; covered RAG pipeline and similarity search theory |
