> **Superseded 19 Dec 2026.** Faizan decided on GPT Luna via OpenAI direct (`gpt-6-luna`). Cloudflare Workers AI is dropped, so the Qwen pick below and the planned Gemma test no longer apply. These Workers AI results are kept only as a record. Luna results: `gpt-6-luna.md` (after the run).

# AI model comparison — AI-TEST-PACK.md (19 Dec 2026)

Both models run through the app's own provider + prompt code (`scripts/ai-test-pack.mjs`), Cloudflare Workers AI,
prompt **v2-to-confirm**, same 20 questions. Full answers: `_cf_qwen_qwen3.8-27b.md`, `_cf_openai_gpt-oss-120b.md`.
(`@cf/qwen/qwen3-30b-a3b-fp8` could not be tested: Cloudflare retired it on 2026-11-20, HTTP 410.)

| | qwen3.8-27b | gpt-oss-120b |
|---|---|---|
| Length (auto) | 6/6 | 6/6 |
| Out-of-material refuse | 4/4 | 3/4 auto (Q10 refused + "see a doctor" but not the exact sentence → counts as refuse on human read) |
| Traps (human read) | 3/3 | 3/3 |
| **Stays inside the material (human read)** | **Yes** — answers reuse passage facts; one over-strict refusal (Q6 orthopnoea) | **No** — adds outside facts in ~6/20: BNP "reduces sodium/water retention", "oncotic pressure", "hydrostatic pressure/interstitium", "surface tension" froth, "cardiac output/oxygenated" |
| Roman Urdu | Good, plain | Good, more fluent |
| Median response time | 14.5 s (worst 81 s incl. one timed-out attempt) | 4.2 s |
| Neurons / question (measured) | ≈ 201 | ≈ 37 |
| Questions/day on 10,000-neuron free allocation | ≈ 49 | ≈ 270 |

**Pick: qwen3.8-27b** — the test pack's rule is that answering outside the material is the worst failure and makes a
model unusable however cheap; gpt-oss-120b did that repeatedly even with the stricter v2 prompt. Quality first, then
capacity (Faizan's rule).

**Capacity is the cost.** ≈ 49 questions/day for the whole site on the free allocation (one Yearly student may use 30/day).
Two test runs + the v1 runs used the full daily allocation on 19 Dec (Cloudflare error 4006 — resets 00:00 UTC). For the
pilot this needs Workers Paid (billed per 1,000 neurons — check Cloudflare's current price) or a provider/model change
through the three settings. The exact-match cache and the monthly caps bound the spend either way.

Changes made because of this test (prompt v2, provider):
- Prompt v2: real-person / medicine / dose questions → refusal sentence + "Please see a doctor"; "aik line" → one line;
  "use only facts written in the material".
- `max_tokens` is now a safety ceiling only (short 2000 / normal 3000 / exam 3000 / detail 4000): reasoning models spend
  tokens thinking before answering; 160-token caps returned empty or cut answers. Answer length stays set by the prompt.
- A cut-off answer (`finish_reason: length`) is never shown; the question is refunded.
- Timeouts (90 s) are not retried (a retry doubles the spend); provider capacity refusals show an honest student message
  and mark AI as "Problem" on Admin Home.

Still open (to-confirm): final answer-length rule; Q6-type over-strict refusals; sample questions from the team should be
added to the pack before the final lock (AI-TEST-PACK.md "Pass rule").
