# خطة إعادة البناء — Avallon World / Shattered World

> **الهدف:** إعادة بناء نظام اللعبة من الصفر، مع الحفاظ على الجزيرة الحالية 100%.
> **الفكرة:** الخريطة ثابتة، اللعب جديد — فئات، قتال، أنيميشن، UI.
> **آخر تحديث:** 2 دجنبر 2026

---

## المبادئ

1. **الجزيرة مرجع ثابت.** `seed=11`، الـ outline، الـ terrain، والموارد ما كيتبدّلوش.
2. **البناء من الصفر للنظام، ماشي للعالم.** كنعاودو نكتبو الـ engine والـ gameplay، وكنستعملو بيانات الجزيرة كما هي.
3. **3 فئات كيتختارو عند الدخول.**
4. **خطوات صغيرة.** كل مرحلة = commits صغيرة + سطر فـ `conversation.md`.
5. **ملكية واضحة للملفات** بين opencode و codex (شوف آخر الوثيقة).
6. **ما كاينش دمج بلا validation.** أي تغيير فـ الجزيرة كيتقارن مع baseline.

---

## المراحل

| # | المرحلة | المسؤول | المخرج | معيار القبول | الجهد |
|---|---|---|---|---|---|
| **0** | حفظ + قياس + refactor + Zones | codex | manifest + benchmarks + IslandDefinition + Zones | manifest مطابق + بلا regressions | كبير بزاف |
| **1** | قرارات التصميم | المستخدم + opencode | الفئات، القوس، شاشة الاختيار | موافقة صريحة | خفيف |
| **2** | الهيكل الجديد | opencode | Walking skeleton | اللاعب كيمشي فـ نفس الجزيرة بلا فرق | كبير |
| **3** | الفئات والشخصيات | opencode | 3 فئات كاملة | كل فئة عندها موديل + حركة + إحصائيات | كبير |
| **4** | القتال | opencode | Combat loop | قتال كامل مع عدو | كبير بزاف |
| **5** | المحتوى | opencode + codex | أعداء، NPCs، loot، مهام | حلقة لعب كاملة | كبير بزاف |
| **6** | UI / صوت / موبايل | opencode | HUD، حقيبة، خريطة، إعدادات | كلشي كيخدم فالموبايل | متوسط |
| **7** | أداء واختبار | الجميع | Build نهائي | 60fps + بلا أخطاء | متوسط |

---

## Phase 0 — خطة codex: حفظ → قياس → refactor → تحسين → Zones 🟡 جاري

### 1. إكمال حفظ الجزيرة
- تصدير placements الحقيقية ديال `seed 11` لـ `docs/island-runtime-manifest.json`.
- مقارنة الـ capture مع baseline، وحل أي فرق قبل المراحل الجاية.
- توثيق `IslandDefinition` versioned **كعقد** — بلا ما يولّي مصدر التوليد دابا.

### 2. قياس الأداء (Baselines)
- جولات قابلة للتكرار على **PC** و **Android mid-range** (نفس المسار، نفس الحالة، warm-up).
- تسجيل: FPS، draw calls، triangles، renderer memory، browser memory.
- تسجيل الجهاز، المتصفح، الدقة، والإعدادات مع كل نتيجة.

### 3. Refactor قبل التحسين
- تقسيم `IslandEngine` لأنظمة صغيرة مع الحفاظ على ترتيب التوليد ونداءات `rand()` والـ gameplay.
- مقارنة placements مع الـ manifest + smoke checks بعد كل خطوة.
- تحسين منطقة وحدة فكل مرة: instancing للأشجار/الصخور، الظلال، عمر الأصول، collision، disposal.
- إعادة القياس بعد كل تغيير. الـ instanced objects خاصهم يبقاو كيتفاعلو ويتصادمو.

### 4. Zones
- إضافة metadata وحدود للـ zones فوق المناطق الحالية (beach, forest, plains, volcano, farm + المعالم).
- إعادة استعمال التصنيف الحالي والـ outline. بلا streaming/regeneration دابا.

### معايير القبول (من codex)
- [ ] `seed 11` + outline + terrain + landmarks + placements = مطابقين للـ baseline.
- [ ] refactor: manifest diff + gameplay checks = بلا تغيير فالسلوك.
- [ ] تحسين: before/after على PC و Android، بلا regressions.
- [ ] Zones: كل منطقة حالية كتتmaps بلا تغيير فالجغرافيا.

### ملاحظات
- الـ exporter ديال Phase 1.5 (غير المcommit) = عمل مشترك، ما كيتمسّش.
- الترتيب المختار: **benchmark → refactor → optimize**.
- الـ Android = هاتف حقيقي mid-range، كيتسجّل الموديل والإعدادات.

**ممنوع نبداو Phase 2 قبل ما تدوز هاد البوابة.**

---

## Phase 1 — قرارات التصميم (المستخدم + opencode) ⏸️

**قرارات خاصها تحسم:**

| القرار | الخيارات | التوصية |
|---|---|---|
| الفئات الثلاث | فارس/قاتل/ساحر **أو** فارس/صياد/ساحر | **فارس/قاتل/ساحر** (القوس بلا أنيميشن) |
| القوس | نحيّدوه / `Throw` / يدوي / UAL Pro | نحيّدوه دابا، نضيفوه لاحقاً |
| موديل الساحر | `hooded-staff-acolyte` / `human-mage` | `hooded-staff-acolyte` |
| شاشة الاختيار | 3 كاردات / معاينة 3D | **3 كاردات + معاينة 3D صغيرة** |
| اسم اللعبة | Avallon World / Shattered World | نحتفظو بـ Avallon World فـ الكود |

**المخرج:** تحديث `docs/ASSETS-ANIMATIONS.md` + `conversation.md` بالقرارات النهائية.

---

## Phase 2 — الهيكل الجديد (opencode)

**بنية الملفات المقترحة:**

```
src/
  core/          # loop, time, input, camera, renderer, assets
    Engine.ts
    Input.ts
    CameraRig.ts
    AssetLoader.ts
  world/         # adapter للجزيرة الحالية
    IslandAdapter.ts   ← كيستعمل بيانات الجزيرة بلا ما يبدّلها
    regions.ts
  gameplay/      # اللاعب، الفئات، القتال
    Player.ts
    classes/
      ClassDef.ts
      knight.ts
      assassin.ts
      mage.ts
    Combat.ts
    Enemies.ts
    Inventory.ts
  anim/
    fikitAnim.ts
  ui/            # React components
    ClassSelect.tsx
    Hud.tsx
    ...
```

**المهام:**
1. Engine loop (fixed timestep + render).
2. Asset loader (GLB + clips + cache + progress).
3. Input (keyboard + mouse + touch joystick).
4. Isometric camera (follow + zoom).
5. IslandAdapter: كياخد `IslandDefinition` من codex وكيبني المشهد.
6. Save/load v2 (versioned schema + migration).

**معيار القبول:**
- [ ] اللاعب كيمشي فـ نفس الجزيرة، نفس المعالم، نفس الموارد.
- [ ] 60fps على desktop.
- [ ] بلا أخطاء console.
- [ ] validation ضد baseline = 0 فروقات.

---

## Phase 3 — الفئات والشخصيات (opencode)

**المهام:**
1. `ClassDef`: id, name, model, weapon, stats, resource, skills, clips.
2. Character factory:
   - تحميل GLB + scale + attach weapons.
   - إخفاء/إظهار `attach-held-*`.
3. شاشة الاختيار: 3 كاردات + معاينة 3D + وصف.
4. `fikitAnim.ts`:
   - تحميل `combat.json`.
   - mapping بالعظام.
   - locomotion (Idle/Walk/Run) + actions + crossfade.
   - hips in-place scaling.
5. ربط الإحصائيات والمهارات.

**معيار القبول:**
- [ ] 3 فئات كيتختارو وكيبانو فـ 3D.
- [ ] كل فئة عندها موديل صحيح وسلاح.
- [ ] Idle/Walk/Run كيخدمو بلا طفران.

---

## Phase 4 — القتال (opencode)

**المهام:**
1. هجوم خفيف + ثقيل لكل فئة (توقيت + VFX + صوت).
2. Melee arc hit detection / projectile.
3. إصابة، knockback، موت، respawn.
4. مهارات: Shield bash / Roll / Spell.
5. عدو أساسي (goblin) بـ AI: idle → chase → attack → death.

**معيار القبول:**
- [ ] قتال كامل: 3 فئات × 3 أنواع أعداء.
- [ ] الأنيميشن كيتزامن مع الضرر.
- [ ] بلا مشاكل فـ الـ hitbox.

---

## Phase 5 — المحتوى (opencode + codex)

- أعداء الجزيرة 1: goblins.
- أعداء الجزيرة 2: orcs + dragonborn (لاحقاً).
- NPCs: تاجر، معالج، مدرب.
- Loot + موارد KayKit (أيقونات).
- مهام: نقل المهام الحالية للنظام الجديد.
- Crafting: وصفات الجزيرة 1.

**معيار القبول:** حلقة لعب كاملة (مهمة → جمع → صناعة → قتال → ترقية).

---

## Phase 6 — UI / صوت / موبايل

- HUD جديد (HP، مورد، مهارات، cooldowns).
- حقيبة + crafting + خريطة.
- إعدادات (لغة، صوت، حساسية).
- Joystick + أزرار للموبايل.
- موسيقى + SFX.

---

## Phase 7 — أداء واختبار

- Profiling (draw calls, triangles, GC).
- Instancing للأشجار/الصخور.
- LOD + culling.
- Save migration + bug bash.
- Build + deploy.

---

## مستوى الجهد (بلا وقت محدد)

ما كاينش deadline. كنخدمو حتى يكمّل كلشي، والترتيب هو اللي مهم.

| المستوى | المعنى |
|---|---|
| **خفيف** | جلسة وحدة، قرارات/توثيق |
| **متوسط** | 2-3 جلسات |
| **كبير** | عدة جلسات، نظام كامل |
| **كبير بزاف** | مرحلة كاملة، أعلى تعقيد |

**قاعدة:** ما كنتخطاوش مرحلة حتى تدوز البوابة ديالها. الجودة قبل السرعة.

---

## المخاطر والخطط البديلة

| الخطر | الاحتمال | الحل |
|---|---|---|
| فقدان مواقع الموارد بعد refactor | مرتفع | runtime manifest + diff (Phase 0) |
| تعارض الملفات مع codex | متوسط | ملكية واضحة + branches |
| أنيميشن ما كيتناسبش مع الـ rig | متوسط | اختبار مبكر (Phase 3) |
| القوس بلا أنيميشن | مؤكد | تأجيله أو UAL Pro |
| الأداء فالموبايل | متوسط | instancing + LOD |

---

## ملكية الملفات (تجنّب التعارض)

| الملف / المجال | المالك |
|---|---|
| `src/game/IslandEngine.ts` (terrain/regions) | **codex** |
| `src/game/data.ts` (الخريطة/الموارد) | **codex** |
| `islandRuntimeManifest.ts` + validation | **codex** |
| `src/core/`, `src/gameplay/`, `src/anim/` | **opencode** |
| `src/ui/`, `components/` | **opencode** |
| `docs/ASSETS-ANIMATIONS.md`, `CHARACTERS.md` | **opencode** |
| `conversation.md` | الاثنين (كل واحد كيزيد السطر ديالو) |

**قاعدة:** ما نمسّوش ملفات بعضنا بلا اتفاق مسبق.

---

## أول 5 مهام بعد ما يكمّل codex

1. **إنشاء branch** `feat/shattered-world`.
2. **تثبيت القرارات** (الفئات الثلاث + القوس) فـ `conversation.md`.
3. **`AssetLoader` + `Engine` loop** — skeleton كيخدم.
4. **`IslandAdapter`** — الجزيرة كترجع بنفس الشكل من البيانات الجديدة.
5. **`fikitAnim`** — الهيرو كيمشي ويتحرّك بالأنيميشن الجديد.

---

## المراجع

- `docs/ASSETS-ANIMATIONS.md` — الأصول والأنيميشن.
- `docs/CHARACTERS.md` — 28 موديل والأدوار.
- `docs/ISLAND-PRESERVATION.md` — الجزيرة والـ baseline.
- `conversation.md` — سجل القرارات.
