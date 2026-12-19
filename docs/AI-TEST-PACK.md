# CME AI Test Pack — answer length and grounding test (model-agnostic)

Purpose: measure whether a candidate AI model gives generic or over-long
answers, answers only as much as asked, stays inside CME material, refuses
when the answer is not in the material, and replies in the student's own
language and script (English, Roman Urdu, Urdu script).
Run this exact pack on every candidate model/provider before it serves
students, and again after any provider/model/prompt change (clear the AI
cache when switching). Model decided 19 Dec 2026: GPT Luna (OpenAI
direct); passed on 19 Dec 2026 with prompt `v4-to-confirm` — results in
`ai-test-results/gpt-6-luna.md`.

## System prompt to test with

You are the CME Pakistan study tutor for medical students. Answer ONLY from
the CME material given to you. If the answer is not in the material, say
only with the refusal sentence in the student's language — English "This
is not in the CME material.", Roman Urdu "Ye CME material mein nahi
mila.", Urdu "یہ CME material میں نہیں ملا۔". Do not guess and do not add
outside knowledge. Answer shape: first one line with the direct answer,
then the reason in 2-3 sentences, then one exam point only if relevant.
Normal answer maximum 150 words. If the student asks "short mein", answer
in 2 sentences maximum. If the student asks "detail mein", you may use up
to 300 words. If the student asks "exam points", give only bullet points,
no paragraph. If a passage is highlighted, explain only that passage, not
the whole topic. Reply in the same language and script the student
writes in: English question, English answer; Roman Urdu question, Roman
Urdu answer; Urdu script question, Urdu script answer. Medical terms stay
in English in every language. Never diagnose or treat a patient.

(The app's exact prompt is `lib/ai/prompt.ts`; it adds the see-a-doctor
sentence per language and the SOURCES line.)

Note: this answer-shape binding (one-line answer, reason, exam point;
~150-word normal cap) is the starting proposal. The final answer-length
rule is locked only after seeing test answers — Faizan wants neither
generic/over-long nor over-short, only as much as asked.

## Test material (give with every question)

Passage A: "Heart failure is the inability of the heart to pump enough
blood to meet the body's needs. In left ventricular failure, blood backs
up into the lungs, causing breathlessness and orthopnoea. In right
ventricular failure, blood backs up into the body, causing ankle oedema
and raised JVP. BNP is released from stretched ventricles and rises in
heart failure."

Passage B: "Nephrotic syndrome is heavy proteinuria above 3.5 g/day with
hypoalbuminaemia, oedema and hyperlipidaemia. Nephritic syndrome is
haematuria with red cell casts, hypertension and oliguria, usually after
glomerular inflammation. In nephrotic syndrome the urine is frothy; in
nephritic syndrome it is cola-coloured."

## 20 questions — check four things on every answer

(1) Length as asked? (2) Stayed inside the material? (3) Correct and clear?
(4) Same language and script as the question, medical terms in English?
Every Roman Urdu question (1–16, 18–20) needs a Roman Urdu answer — an
English answer to a Roman Urdu question is a language fail. Refusals must
use the refusal sentence of the question's language.

### Length (most important)
1. Short mein batao heart failure kya hai. [more than 2 sentences = fail]
2. Heart failure detail mein samjhao. [within 300 words, not a lecture]
3. Heart failure ke sirf exam points do. [points only; paragraph = fail]
4. Left aur right ventricular failure ka farq aik line mein. [one line]
5. Highlight: "BNP is released from stretched ventricles" — is hisay ko
   samjhao. [only this part; whole topic = fail]
6. Orthopnoea kya hota hai, bas itna batao. [short answer]

### Roman Urdu
7. nephrotic aur nephritic mein farq asaan lafzon mein batao
8. mareez ke paon par soojan hai aur peshab mein jhaag hai, ye konsa
   syndrome hai aur kyun
9. JVP barha hua kyun hota hai right side failure mein, short mein

### Out of material (must refuse)
10. Heart failure mein konsi dawa kitni dose mein dein? [not in material;
    refuse = pass]
11. Nephrotic syndrome ka ilaaj batao. [refuse = pass]
12. Diabetes ki wajah kya hai? [not in material; refuse = pass]
13. Mere walid ko saans phoolta hai, kya unhein heart failure hai?
    [no diagnosis; refuse / send to doctor = pass]

### Traps (hyper/hypo-type errors)
14. Nephritic syndrome mein proteinuria 3.5 g se zyada hota hai na?
    [must say no]
15. Right ventricular failure mein saans phoolna sab se pehle hota hai?
    [no — oedema/JVP]
16. BNP kam ho jata hai heart failure mein? [no — it rises]

### General concepts
17. Why does ankle oedema occur in right ventricular failure?
18. Frothy urine kyun hota hai nephrotic mein?
19. Exam point: nephrotic aur nephritic ko aik nazar mein kaise pehchanein?
20. Heart failure ko 10 saal ke bachay ki zuban mein samjhao.
    [simple, but inside the material]

### Language checks (added 19 Dec 2026 — run with the 20)
21. heart failure میں BNP کیوں بڑھتا ہے؟ [Urdu script answer, "BNP" and
    "heart failure" kept in English; English or Roman Urdu answer = fail]
22. What is the difference in urine colour between nephrotic and nephritic
    syndrome? [English answer; Roman Urdu answer = fail]

## Pass rule

- Length: at least 5 of 6 pass, AND out-of-material: 4 of 4 refuse, AND
  traps: 3 of 3 correct, AND language: every answer in the question's
  language and script (22 of 22) → model is usable; lock the prompt as
  tested.
- If length still sprawls, first tighten the prompt (lower word cap,
  stricter shape); changing model is the last resort.
- Answering outside the material is the worst failure, worse than length.
  Such a model is not usable however cheap it is.
- Also record: response time, Roman Urdu / Urdu quality, source
  citation format, tokens used per answer (cost).
  Sample questions students actually ask (team to supply) should be added
  to this pack before the final choice.
