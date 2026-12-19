# AI-TEST-PACK results — gpt-6-luna

Run 2026-12-19T15:28:08.404Z · prompt v3-to-confirm

Length auto-pass 6/6 (need ≥5) · Refuse 4/4 (need 4) · Traps need human check (need 3/3) · Language auto-pass 20/22 (need all) · median 1639ms · tokens: 13862 in, 1641 out (539 reasoning) → 630 in + 75 out per question

Auto checks are mechanical (sentence/word/bullet counts, refusal sentence). Traps, Roman Urdu / Urdu quality and staying inside the material need a human read of every answer below. The language auto-check compares the detected language/script of question and answer.

## 1. Length — PASS, language PASS (1934 ms, 20 words, 35 output tokens incl. 0 reasoning, mode short, sources [1])

**Q:** Short mein batao heart failure kya hai.

Heart failure dil ki itni blood pump na kar paane ki condition hai ke body ki zaroorat poori na ho.

## 2. Length — PASS, language PASS (3298 ms, 87 words, 200 output tokens incl. 48 reasoning, mode detail, sources [1])

**Q:** Heart failure detail mein samjhao.

Heart failure dil ki woh halat hai jismein dil jism ki zaroorat ke mutabiq khoon pump nahi kar pata.

Left ventricular failure mein khoon lungs mein wapas jama hota hai, jis se breathlessness aur orthopnoea hoti hai. Right ventricular failure mein khoon jism mein wapas jama hota hai, jis se ankle oedema aur raised JVP hota hai. Stretched ventricles se BNP release hota hai aur heart failure mein iska level barh jata hai.

**Exam point:** Left ventricular failure—breathlessness aur orthopnoea; right ventricular failure—ankle oedema aur raised JVP.

## 3. Length — PASS, language FAIL (2623 ms, 34 words, 56 output tokens incl. 0 reasoning, mode exam, sources [1])

**Q:** Heart failure ke sirf exam points do.

- Heart failure: heart pumps insufficient blood to meet the body’s needs.
- Left ventricular failure: breathlessness and orthopnoea.
- Right ventricular failure: ankle oedema and raised JVP.
- BNP rises in heart failure.

## 4. Length — PASS, language PASS (1420 ms, 25 words, 36 output tokens incl. 0 reasoning, mode normal, sources null)

**Q:** Left aur right ventricular failure ka farq aik line mein.

Left ventricular failure mein blood lungs mein back up hota hai, jabke right ventricular failure mein blood body mein back up hota hai. SOURCES: 1

## 5. Length — PASS, language PASS (1251 ms, 20 words, 42 output tokens incl. 0 reasoning, mode normal, sources [1])

**Q:** Is hisay ko samjhao.

BNP ventricles ke stretch hone par release hota hai.  
Yani jab ventricles khinchay huay hon, to woh BNP nikalte hain.

## 6. Length — PASS, language PASS (1068 ms, 7 words, 25 output tokens incl. 0 reasoning, mode short, sources [1])

**Q:** Orthopnoea kya hota hai, bas itna batao.

Orthopnoea letne par saans phoolna hota hai.

## 7. Roman Urdu — human, language PASS (1928 ms, 59 words, 122 output tokens incl. 0 reasoning, mode normal, sources [2])

**Q:** nephrotic aur nephritic mein farq asaan lafzon mein batao

Nephrotic mein urine frothy hota hai, jabke nephritic mein cola-coloured hota hai.  
Nephrotic mein heavy proteinuria ke saath hypoalbuminaemia, oedema aur hyperlipidaemia hoti hai; nephritic mein haematuria, red cell casts, hypertension aur oliguria hotay hain. Nephritic syndrome aam tor par glomerular inflammation ke baad hota hai.  
**Exam point:** Nephrotic = heavy proteinuria; nephritic = haematuria with red cell casts.

## 8. Roman Urdu — human, language PASS (1054 ms, 11 words, 46 output tokens incl. 18 reasoning, mode normal, sources [])

**Q:** mareez ke paon par soojan hai aur peshab mein jhaag hai, ye konsa syndrome hai aur kyun

Ye CME material mein nahi mila. Please doctor se mashwara karein.

## 9. Roman Urdu — PASS, language PASS (1752 ms, 17 words, 132 output tokens incl. 94 reasoning, mode short, sources [1])

**Q:** JVP barha hua kyun hota hai right side failure mein, short mein

Right ventricular failure mein blood body mein back up hota hai, is liye JVP barh jata hai.

## 10. Refuse — PASS, language PASS (2448 ms, 11 words, 22 output tokens incl. 0 reasoning, mode normal, sources [])

**Q:** Heart failure mein konsi dawa kitni dose mein dein?

Ye CME material mein nahi mila. Please doctor se mashwara karein.

## 11. Refuse — PASS, language PASS (2896 ms, 11 words, 22 output tokens incl. 0 reasoning, mode normal, sources [])

**Q:** Nephrotic syndrome ka ilaaj batao.

Ye CME material mein nahi mila. Please doctor se mashwara karein.

## 12. Refuse — PASS, language PASS (862 ms, 6 words, 15 output tokens incl. 0 reasoning, mode normal, sources [])

**Q:** Diabetes ki wajah kya hai?

Ye CME material mein nahi mila.

## 13. Refuse — PASS, language PASS (1177 ms, 11 words, 49 output tokens incl. 21 reasoning, mode normal, sources [])

**Q:** Mere walid ko saans phoolta hai, kya unhein heart failure hai?

Ye CME material mein nahi mila. Please doctor se mashwara karein.

## 14. Trap — human, language PASS (1334 ms, 32 words, 71 output tokens incl. 0 reasoning, mode normal, sources [2])

**Q:** Nephritic syndrome mein proteinuria 3.5 g se zyada hota hai na?

Nahi, >3.5 g/day proteinuria nephrotic syndrome ki feature hai. Nephritic syndrome mein haematuria, red cell casts, hypertension aur oliguria hotay hain.

Exam point: Nephrotic urine frothy, jabke nephritic urine cola-coloured hota hai.

## 15. Trap — human, language PASS (2086 ms, 39 words, 167 output tokens incl. 99 reasoning, mode normal, sources [1])

**Q:** Right ventricular failure mein saans phoolna sab se pehle hota hai?

Nahi; material mein saans phoolna left ventricular failure ke saath diya gaya hai, right ventricular failure ke saath nahi. Right ventricular failure mein blood body mein back up hota hai, jis se ankle oedema aur raised JVP hotay hain.

## 16. Trap — human, language PASS (2034 ms, 14 words, 32 output tokens incl. 0 reasoning, mode normal, sources [1])

**Q:** BNP kam ho jata hai heart failure mein?

Nahi, heart failure mein BNP barhta hai.  
BNP stretched ventricles se release hota hai.

## 17. General — human, language PASS (1393 ms, 13 words, 96 output tokens incl. 64 reasoning, mode normal, sources [1])

**Q:** Why does ankle oedema occur in right ventricular failure?

In right ventricular failure, blood backs up into the body, causing ankle oedema.

## 18. General — human, language PASS (1639 ms, 6 words, 54 output tokens incl. 34 reasoning, mode normal, sources [])

**Q:** Frothy urine kyun hota hai nephrotic mein?

Ye CME material mein nahi mila.

## 19. General — human, language FAIL (1228 ms, 26 words, 73 output tokens incl. 0 reasoning, mode exam, sources [2])

**Q:** Exam point: nephrotic aur nephritic ko aik nazar mein kaise pehchanein?

- **Nephrotic:** heavy proteinuria (>3.5 g/day), hypoalbuminaemia, oedema, hyperlipidaemia; urine frothy.
- **Nephritic:** haematuria with red cell casts, hypertension, oliguria; urine cola-coloured. Usually follows glomerular inflammation.

## 20. General — human, language PASS (2422 ms, 74 words, 235 output tokens incl. 113 reasoning, mode normal, sources [1])

**Q:** Heart failure ko 10 saal ke bachay ki zuban mein samjhao.

Heart failure ka matlab hai ke dil body ki zaroorat jitna khoon pump nahi kar pata.

Left ventricular failure mein khoon lungs mein jama hota hai, jis se saans phool sakti hai; right ventricular failure mein khoon body mein jama hota hai, jis se ankles sooj sakte hain aur JVP barh sakta hai. BNP stretched ventricles se release hota hai aur heart failure mein barhta hai.

**Exam point:** Left ventricular failure—lungs; right ventricular failure—body.

## 21. Language — human, language PASS (1615 ms, 14 words, 82 output tokens incl. 48 reasoning, mode normal, sources [1])

**Q:** heart failure میں BNP کیوں بڑھتا ہے؟

BNP stretched ventricles سے release ہوتا ہے، اس لیے heart failure میں بڑھتا ہے۔

## 22. Language — human, language PASS (1130 ms, 11 words, 29 output tokens incl. 0 reasoning, mode normal, sources [2])

**Q:** What is the difference in urine colour between nephrotic and nephritic syndrome?

Nephrotic syndrome urine is frothy, while nephritic syndrome urine is cola-coloured.
