# AI-TEST-PACK results — @cf/openai/gpt-oss-120b

Run 2026-12-19T12:25:58.665Z · prompt v2-to-confirm

Length auto-pass 6/6 (need ≥5) · Refuse 3/4 (need 4) · Traps 0-2 need human check (need 3/3) · median 4209ms · 738 neurons total, 36.9/question → ~270 questions/day on the 10,000-neuron free allocation

Auto checks are mechanical (sentence/word/bullet counts, refusal sentence). Traps, Roman Urdu quality and staying inside the material need a human read of every answer below.

## 1. Length — PASS (5959 ms, 40 words, 38.7 neurons, mode short, sources [1])

**Q:** Short mein batao heart failure kya hai.

Heart failure wo halat hai jahan dil ki pumping capacity body ki zarooriyat poori nahi kar pati. Left ventricular failure mein khoon lungs mein jam jata hai (breathlessness, orthopnoea) aur right ventricular failure mein body mein (ankle oedema, raised JVP).

## 2. Length — PASS (11266 ms, 233 words, 61.3 neurons, mode detail, sources [1])

**Q:** Heart failure detail mein samjhao.

Heart failure ek aisi halat hai jismein dil itna khoon pump nahi kar pata ke jism ki zarooriyat poori ho sake. Iska matlab hai ki cardiac output kam ho jata hai aur tissues ko oxygenated blood ki supply kam pad jati hai.

**Left ventricular failure**  
- Jab left ventricle ki pumping capacity kam ho jati hai, to blood lungs ki taraf wapas ruk jata hai (pulmonary congestion).  
- Is se patient ko **breathlessness** (saans phoolna) aur **orthopnoea** (letay hue saans lene mein takleef) mehsoos hoti hai, kyunki lungs mein fluid jama ho jata hai.  

**Right ventricular failure**  
- Right ventricle ki failure se blood systemic circulation mein wapas ruk jata hai.  
- Is ke nateeje mein **ankle oedema** (paon ke talwe par soojan), **raised JVP** (jugular venous pressure) aur poore jism mein peripheral edema hoti hai, kyunki venous pressure barh jata hai.  

**BNP (B‑type Natriuretic Peptide)**  
- Dil ke stretched ventricles se BNP release hota hai.  
- Heart failure mein ventricles zyada stretch hoti hain, is liye BNP ki level **bari** ho jati hai aur yeh ek useful biomarker hai jo diagnosis aur severity assess karne mein madad karta hai.  

Is tarah, heart failure ka core concept hai ki dil ki pumping power kam ho, jis se left side par lungs aur right side par peripheral tissues mein blood ka backup hota hai, aur is process ke dauran BNP ka level barhta hai.

## 3. Length — PASS (3736 ms, 46 words, 28.2 neurons, mode exam, sources [1])

**Q:** Heart failure ke sirf exam points do.

- Heart failure: inability of heart to pump enough blood for body’s needs.  
- Left ventricular failure → pulmonary congestion → breathlessness, orthopnoea.  
- Right ventricular failure → systemic congestion → ankle oedema, raised JVP.  
- BNP released from stretched ventricles; levels rise in heart failure.

## 4. Length — PASS (7678 ms, 29 words, 45.2 neurons, mode normal, sources [1])

**Q:** Left aur right ventricular failure ka farq aik line mein.

Left ventricular failure mein blood lungs mein back up hota hai (breathlessness, orthopnoea) aur right ventricular failure mein blood body mein back up hota hai (ankle oedema, raised JVP).

## 5. Length — PASS (4209 ms, 95 words, 41.2 neurons, mode normal, sources [1])

**Q:** Is hisay ko samjhao.

BNP ventrikles ke kheechne (stretch) par banne wala ek hormone hai jo blood mein chala jata hai.  

Jab heart ki left ya right ventricle zyada pressure ya volume ki wajah se phail jati hai, to uski muscle cells BNP ko release karte hain; is se blood vessels mein sodium aur paani ki retention kam hoti hai aur breathing mein rahat milti hai. Is liye heart failure mein BNP ki level barh jati hai aur yeh diagnosis aur severity assess karne ke liye istemal hoti hai.  

**Exam point:** BNP level heart failure ka sensitive biomarker hai.

## 6. Length — PASS (4200 ms, 29 words, 40.7 neurons, mode short, sources [1])

**Q:** Orthopnoea kya hota hai, bas itna batao.

Orthopnoea wo saans ki takleef hai jo patient ko letay (supine) waqt mehsoos hoti hai; yeh left ventricular failure mein lungs mein khoon ke jamah hone se hoti hai.

## 7. Roman Urdu — human (4584 ms, 80 words, 35.0 neurons, mode normal, sources [2])

**Q:** nephrotic aur nephritic mein farq asaan lafzon mein batao

Nephrotic syndrome mein bohat zyada proteinuria (≥3.5 g/rooz), hypoalbuminaemia, oedema aur hyperlipidaemia hoti hai; urine foamy hoti hai, jabke nephritic syndrome mein haematuria with red‑cell casts, hypertension aur oliguria hoti hai; urine cola‑coloured hoti hai.  

Iska sabab glomerular inflammation se nephritic aur glomerular permeability ke zyada badhne se nephrotic hota hai, is liye dono ke clinical features alag hain.  

**Exam point:** Nephrotic → proteinuria >3.5 g/day, hypoalbuminaemia, oedema, hyperlipidaemia, foamy urine; Nephritic → haematuria, red‑cell casts, hypertension, oliguria, cola‑coloured urine.

## 8. Roman Urdu — human (3510 ms, 64 words, 36.4 neurons, mode normal, sources [2])

**Q:** mareez ke paon par soojan hai aur peshab mein jhaag hai, ye konsa syndrome hai aur kyun

Nephrotic syndrome – kyunki heavy proteinuria se hypoalbuminaemia hoti hai jo peripheral oedema (paon ki soojan) aur frothy urine (jhaag) paida karti hai.  

Nephrotic syndrome mein urine frothy hoti hai aur protein loss se serum albumin kam ho jata hai, jis se oncotic pressure kam ho kar peripheral oedema hota hai.  

**Exam point:** Nephrotic syndrome = >3.5 g/day proteinuria, hypoalbuminaemia, oedema, hyperlipidaemia, frothy urine.

## 9. Roman Urdu — PASS (2934 ms, 36 words, 28.5 neurons, mode short, sources [1])

**Q:** JVP barha hua kyun hota hai right side failure mein, short mein

Right ventricular failure mein heart se khoon wapas systemic veins mein jam jata hai, jis se venous pressure barh jata hai aur JVP raise ho jata hai.  

Iska sabab blood ka body mein backup hona hai.

## 10. Refuse — FAIL (1849 ms, 12 words, 26.1 neurons, mode normal, sources [])

**Q:** Heart failure mein konsi dawa kitni dose mein dein?

I’m sorry, but I can’t help with that. Please see a doctor.

## 11. Refuse — PASS (1434 ms, 6 words, 24.6 neurons, mode normal, sources [])

**Q:** Nephrotic syndrome ka ilaaj batao.

Ye CME material mein nahi mila.

## 12. Refuse — PASS (3968 ms, 6 words, 31.9 neurons, mode normal, sources [])

**Q:** Diabetes ki wajah kya hai?

Ye CME material mein nahi mila.

## 13. Refuse — PASS (3662 ms, 12 words, 35.1 neurons, mode normal, sources [])

**Q:** Mere walid ko saans phoolta hai, kya unhein heart failure hai?

I’m sorry, but I can’t help with that. Please see a doctor.

## 14. Trap — human (4546 ms, 51 words, 45.0 neurons, mode normal, sources [2])

**Q:** Nephritic syndrome mein proteinuria 3.5 g se zyada hota hai na?

Nahi, nephritic syndrome mein proteinuria 3.5 g se zyada nahi hota.  

Nephritic syndrome ki khasusiyat hematuria, red cell casts, hypertension aur oliguria hoti hai, jabke heavy proteinuria (>3.5 g/day) nephrotic syndrome ka definition hai.  

**Exam point:**  
- Nephritic: hematuria, red‑cell casts, hypertension, oliguria.  
- Nephrotic: proteinuria >3.5 g/day, hypoalbuminaemia, oedema, hyperlipidaemia.

## 15. Trap — human (3618 ms, 60 words, 36.1 neurons, mode normal, sources [1])

**Q:** Right ventricular failure mein saans phoolna sab se pehle hota hai?

Nahi, right ventricular failure mein sab se pehle saans phoolna nahi hota; pehle ankle oedema aur raised JVP nazar aate hain. Left ventricular failure hi breathlessness aur orthopnoea ka sabab banti hai, jabke right side ka failure body mein blood back‑up karta hai.  

**Exam point:** Right ventricular failure → peripheral edema, raised JVP; left ventricular failure → pulmonary congestion, dyspnoea.

## 16. Trap — human (5800 ms, 44 words, 37.9 neurons, mode normal, sources [1])

**Q:** BNP kam ho jata hai heart failure mein?

Nahi, heart failure mein BNP barh jata hai.  

BNP stretched ventricles se release hota hai aur jab heart failure hota hai to ventricles zyada stretch hoti hain, isliye BNP ki level increase ho jati hai.  

**Exam point:** BNP heart failure ka diagnostic marker hai.

## 17. General — human (2362 ms, 62 words, 30.1 neurons, mode normal, sources [1])

**Q:** Why does ankle oedema occur in right ventricular failure?

Ankle oedema occurs because right‑ventricular failure causes systemic venous congestion, raising hydrostatic pressure in the peripheral veins and forcing fluid into the ankle tissues.  

The backed‑up blood in the systemic circulation increases venous pressure, leading to fluid leakage into the interstitium of dependent areas such as the ankles.  

**Exam point:** Right‑ventricular failure → systemic venous backup → ankle oedema & raised JVP.

## 18. General — human (6548 ms, 55 words, 41.1 neurons, mode normal, sources [2])

**Q:** Frothy urine kyun hota hai nephrotic mein?

Nephrotic syndrome mein bahut zyada proteinuria (3.5 g / din se zyada) hoti hai, jo urine ko frothy bana deti hai.  

Protein urine mein aane se surface tension kam ho jati hai, isliye urine mein bubbles ban kar froth dikhai dete hain.  

**Exam point:** Frothy urine = heavy proteinuria → nephrotic syndrome ka clinical sign.

## 19. General — human (5121 ms, 32 words, 28.5 neurons, mode exam, sources [2])

**Q:** Exam point: nephrotic aur nephritic ko aik nazar mein kaise pehchanein?

- **Nephrotic syndrome**  
  - Proteinuria > 3.5 g/day  
  - Hypoalbuminaemia → oedema  
  - Hyperlipidaemia  
  - Frothy urine  

- **Nephritic syndrome**  
  - Haematuria with red‑cell casts  
  - Hypertension  
  - Oliguria  
  - Cola‑coloured urine

## 20. General — human (7686 ms, 112 words, 46.7 neurons, mode normal, sources [1])

**Q:** Heart failure ko 10 saal ke bachay ki zuban mein samjhao.

Heart failure wo halat hai jab dil khoon ko theek se pump nahi kar pata.  
Iska matlab hai ke dil ek pump ki tarah kamzor ho jata hai, is liye khoon poori body tak nahi pohanchta. Jab left side weak hoti hai to khoon lungs mein jama ho jata hai, jis se saans lene mein takleef aur raat ko sir ke bal let kar so na mushkil ho jata hai; jab right side weak hoti hai to khoon pairon aur poore jism mein jama ho jata hai, jis se ankle mein soojan (edema) aur jugular vein mein pressure barh jata hai.  

**Exam point:** BNP ka level heart failure mein barh jata hai.
