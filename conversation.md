# سجل القرارات والتنفيذ — Avallon World

> **القاعدة:** كل قرار أو تعديل كيتنفّذ، كيتسجّل هنا باختصار — سطر أو جوج لكل حاجة، مع الملفات المعنية.
> هاد الملف هو نقطة التنسيق بين **opencode** و **codex** باش ما نعاودوش نفس الخدمة ولا نتناقضو.

---

## كيفاش تكتب هنا

```
### [agent] — YYYY-MM-DD
- القرار: ...
- الملفات: ...
- الحالة: ✅ تم / 🟡 جاري / ⏸️ موقوف
```

- **opencode** = الكود ديال اللعبة، الفئات، الأنيميشن، الـ UI.
- **codex** = حفظ الجزيرة، التوثيق، الـ validation، الـ zones.

---

## 2026-12-02

### opencode — تحليل الأصول (بدون تعديل)
- القرار: تحليل فولدر `/home/elreec/Downloads/fikit` كامل (3 packs).
- النتيجة: 68 قطعة vault + 60 قطعة farm + KayKit resources + **95 أنيميشن** من `polyfork.dev/anim/clips.json`.
- الملفات: لا شيء (قراية فقط).
- الحالة: ✅ تم

### opencode — وثيقة الأصول والأنيميشن
- القرار: توثيق كل الأصول والأنيميشن والتراخيص وخطة الفئات.
- الملفات: `docs/ASSETS-ANIMATIONS.md` (جديد).
- الحالة: ✅ تم

### opencode — تجهيز أصول الفئات
- القرار: نسخ 3 موديلات + سلاحين للمشروع، وتقطيع 33 clip من 95.
- الملفات:
  - `public/assets/characters/human-knight.glb`
  - `public/assets/characters/elf-hunter.glb`
  - `public/assets/characters/hooded-staff-acolyte.glb`
  - `public/assets/characters/recurve-hunting-bow.glb`
  - `public/assets/characters/living-wood-druid-staff.glb`
  - `public/assets/animations/combat.json` (789 KB)
  - `public/assets/animations/manifest.json`
- الحالة: ✅ تم

### opencode — Git
- القرار: تهيئة git فالمشروع + أول commit.
- التفاصيل: branch `main`، commit `cd71cf7`، 56 ملف، `.env` و`node_modules` و`dist` مستثنيين.
- الحالة: ✅ تم

### opencode — Backup
- القرار: أخذ نسخة كاملة (فيه `.git` و`.env`) قبل البناء من الصفر.
- الملف: `/home/elreec/antigravity/BACKUP/Avallon-World_2026-12-02_1651.zip` (7.3 MB، 241 ملف).
- الحالة: ✅ تم

### opencode — قرارات التصميم (متفق عليها)
- الخريطة والجزيرة **ما كيتبدّلوش** — نفس التضاريس والمناطق والموارد.
- الفئات ولّاو **كيتختارو عند الدخول** ديال اللعبة (ماشي عند المستوى 20).
- **3 فئات**: 🛡️ الفارس (`human-knight`) / 🏹 الصياد (`elf-hunter`) / 🔮 الساحر (`hooded-staff-acolyte`).
- إعادة البناء من الصفر فـ نفس الريبو، مع الاحتفاظ ببيانات الخريطة.
- الحالة: ✅ متفق عليه، ⏸️ التنفيذ موقوف حتى يجي جواب Codex + اللعبة الأخرى للمقارنة.

### opencode — بحث أنيميشن القوس
- القرار: التحقق من توفر أنيميشن قوس مجاني قبل تثبيت فئة الصياد.
- النتيجة: **ما كاينش**. polyfork (95 clip) بلا قوس، و UAL1 Standard (43 clip) و UAL2 Standard (43 clip) بلا قوس. القوس كاين غير فـ النسخ المدفوعة (UAL1 Pro $6.99) أو Mixamo.
- البدائل: `Throw` كبديل (جرّبناه: كيبان كرمية ماشي سهم)، أنيميشن يدوي بالكود، ولا تبديل الفئة.
- الملفات: لا شيء فالمشروع (تحقق فقط).
- الحالة: ⏸️ في انتظار قرار المستخدم

### opencode — خطة إعادة البناء
- القرار: كتابة خطة متعددة المراحل (Phase 0-7) لإعادة بناء النظام مع الحفاظ على الجزيرة.
- الملفات: `docs/PLAN.md` (جديد).
- الحالة: ✅ تم، ⏸️ في انتظار موافقة المستخدم + إكمال Phase 0 ديال codex.

### codex — Roadmap: Preservation + Performance + Refactor + Zones
- القرار: خطة codex الرسمية = إكمال الـ runtime capture → قياس أداء PC وAndroid → refactor `IslandEngine` → تحسين مقاس → Zones.
- الملفات المتوقعة: `docs/island-runtime-manifest.json`، `IslandDefinition` contract، أنظمة جديدة من refactor.
- قيود: ترتيب التوليد و`rand()` ما كيتبدّلوش؛ كل تحسين خاصو before/after؛ الـ exporter غير المcommit كيتمسّ محفوظ.
- الحالة: 🟡 جاري (codex)

### codex — Phase 1: Island Preservation
- القرار: توثيق الجزيرة الحالية كمرجع ثابت (seed=11، outline، terrain، معالم، المناطق وقواعد توزيع الموارد) بلا تغيير ملفات اللعبة.
- النتيجة: تقرير حفظ الجزيرة، اقتراح `IslandDefinition` وZones، لائحة الإحداثيات، checklist، وbaseline جغرافي فيه 220 نقطة للساحل و2812 خلية للمناطق.
- الملفات: `docs/ISLAND-PRESERVATION.md`، `docs/island-preservation-v1-baseline.json`، `docs/island-preservation-v1.svg`.
- الحالة: ✅ تم؛ ما تبدّل حتى ملف ديال كود اللعبة.

### codex — Phase 1.5: Runtime Placement Manifest
- القرار: إضافة مُصدّر تطويري read-only للمواقع والتحويلات الفعلية؛ بلا تغيير للـseed أو RNG أو ترتيب استدعاءاته.
- النتيجة: فحص TypeScript ناجح، وفحص helper طابق 220 نقطة للساحل و2812 خلية مناطق، وأكد أن transforms ديال scene fixture ما تبدلوش.
- الملفات: `src/game/islandRuntimeManifest.ts`، تحديث تطويري محدود فـ`src/game/IslandEngine.ts`، `docs/ISLAND-RUNTIME-MANIFEST.md`، و`docs/ISLAND-RUNTIME-MANIFEST-VALIDATION.md`.
- الحالة: ✅ تم؛ الـruntime capture الحقيقي موجود ودار match مع baseline (220 نقطة ساحل، 2812 خلية، و13 anchor بلا اختلاف).

### codex — تنفيذ خطة الحفظ والقياس
- القرار: تجهيز قياس تطويري ثابت للأداء قبل refactor/optimization، مع إبقاء IslandDefinition كعقد موثق وZones كطبقة على المناطق الحالية.
- النتيجة: زِدنا benchmark recorder للـFPS/frame time وdraw calls وtriangles وrenderer memory counts وذاكرة JS إلا كانت متاحة؛ ما لمسناش ترتيب RNG ولا placement generation.
- الملفات: `src/game/islandBenchmark.ts`، ربط تطويري في `src/game/IslandEngine.ts`، `docs/PERFORMANCE-BENCHMARK.md`، وتحديث وثيقة تحقق manifest.
- الحالة: 🟡 PC baseline موجود (3 captures صالحة)؛ باقي Android (3×60s) قبل refactor والoptimization.

### opencode — PC capture: runtime manifest + performance baseline
- القرار: تشغيل الـcapture اللي كان موقوف على codex، من متصفح opencode (dev server محلي).
- النتيجة: `docs/island-runtime-manifest.json` (4.5 MB، 7346 placement، 421 generated entity، 13 anchor) — المقارنة مع baseline: **match** (220 نقطة ساحل، 2812 خلية، 0 اختلاف). و4 قياسات PC فـ`docs/performance/`، التقرير النظيف: **48.42 FPS**، median 16.7 ms، p95 33.4 ms، 350 draw call، 380k triangle.
- ملاحظات للمرحلة الجاية: median كيبقى 16.7 ms (vsync) والفريمات الضائعة هي المشكل؛ draw calls/geometries كيتبدلو وسط الـcapture (spawn/despawn)؛ لازم reload قبل كل قياس.
- الملفات: `docs/island-runtime-manifest.json`، `docs/performance/pc-run-{1,2,3,4-clean}.json`، `docs/performance/CAPTURE-PC-2026-12-02.md`.
- الحالة: ✅ PC كمل؛ ⏸️ باقي Android (3×60s).

### opencode — إصلاح bug فـ benchmark recorder (ملفات codex)
- القرار: `islandBenchmark.ts` كان كيرمي `ReferenceError: deviceLabel is not defined` من أول frame، فالقياس ما كانش كيوصل. صلّحتها بـ4 سطور: خزّنت `deviceLabel` فـstate ديال الـrun وقريناه من `runState`. وزيد فـ`IslandEngine.ts` بدّلت نوع `__AVALLON_RUN_ISLAND_BENCHMARK__` باش `tsc` يعدّي (TS2683).
- الأثر: غير مسار التطوير (DEV)، بلا أي تبديل فـRNG/terrain/placement. `npx tsc --noEmit` ناجح.
- الملفات: `src/game/islandBenchmark.ts`، `src/game/IslandEngine.ts`.
- الحالة: ✅ مصلّح ومراجع من codex؛ نخلي fix لأنه حفظ label ديال الجهاز فـstate ديال capture، والتقرير الناتج فيه label صحيح.

### opencode — Phase 1: قرارات التصميم (محسومة)
- القرار: 🛡️ **فارس** (`human-knight`) / 🗡️ **قاتل** (`human-assassin`) / 🔮 **ساحر** (`human-mage`). القوس تحيّد؛ القاتل كيستعمل `Throw` (خنجر مرمي). شاشة الاختيار = 3 كاردات.
- السبب: الموديلات الثلاثة Human بنفس الـ rig (22 عظمة) وعندهم Idle/Walk/Run مدمجين + `attach-held-*`؛ و`Throw` طبيعي كرمي خنجر بلا حاجة لـ bow clips.
- الملفات: نسخ `human-assassin.glb`، `human-mage.glb`، `stiletto-dagger.glb`، `magic-wand.glb` لـ`public/assets/characters/`؛ تحديث `docs/ASSETS-ANIMATIONS.md`، `docs/CHARACTERS.md`، `docs/PLAN.md`.
- الحالة: ✅ Phase 1 كمل — Phase 2 مازال موقوف على بوابة Phase 0 ديال codex.

### codex — الخطة الموحدة ديال Avallon (2026-12-02)
- القرار: اعتماد gameplay ideas من GDD الثاني مع تثبيت جزيرة Avallon v1، seed 11، Warrior/Assassin/Mage، أصول Fikit، ودعم العربية والإنجليزية.
- النتيجة: إعادة تنظيم `docs/PLAN.md` إلى Phase 0–8؛ Phase 0 باقي واقف على 3 قياسات Android قبل refactor والتحسينات.
- الملفات: `docs/PLAN.md`.
- الحالة: 🟡 الخطة الرسمية محدثة؛ التنفيذ كيكمل من بوابة Phase 0.

### codex — Warrior basic attack: Sword combo (2026-12-02)
- القرار: اختيار المستخدم أن `Sword combo` يكون الهجوم الأساسي للفارس، ماشي الثقيل؛ clip مدته 3 ثواني وفيه 3 حركات متتابعة.
- التنفيذ المخطط: input واحد يشغل التسلسل كامل، ونربط hit events بكل ضربة بعد التحقق من توقيتها داخل اللعبة.
- الملفات: `docs/PLAN.md`.
- ملاحظة تنسيق: تعريف الفارس الحالي فـ`src/gameplay/classes/knight.ts` حاط `Sword combo` كـheavy؛ يتبدل وقت ربط الـcombat وبالتنسيق مع OpenCode.
- الحالة: ✅ القرار تسجل؛ التنفيذ مؤجل لمرحلة القتال.

### codex — تحسينات الخطة بعد مراجعة GDD (2026-12-02)
- القرار: Phase 5 تجمع أنظمة GDD القابلة للتكييف؛ الـskills تتصمم من clips؛ Sword combo ياخذ input buffer/recovery باش يبقى responsive؛ الأداء يتقاس بـp95/max؛ ومقارنة manifest تفرق بين placements v1 والإضافات المعتمدة.
- القرار: progression سقفو level 50؛ الجزيرة 1 تفتح T1–T2، والجزيرة 2 تفتح T3–T5 حسب جدول الموارد الحالي. ما نعتمدوش level 100 ديال GDD لأنه أكبر من حجم المحتوى المخطط حالياً.
- الملفات: `docs/PLAN.md`.
- الحالة: ✅ الخطة محسنة ومحسومة حسب نطاق اللعب الحالي؛ ما تبدل حتى gameplay code.

### opencode — fikitAnim + تعريفات الفئات + مختبر بصري
- القرار: بناء الأنيميشن والبيانات والفئات **برّا** `IslandEngine` (بلا ما نلمسو ملفات codex)، والتحقق البصري فـ صفحة مختبر مستقلة.
- النتيجة: `FikitAnimator` كيبني `QuaternionKeyframeTrack` لكل عظمة (22) + `Hips.position` (الفارق مضروب فـ `hipsRest.y / 0.95`) وكيخدم بـ`AnimationMixer` (crossfade/loop/timeScale). 3 تعريفات فئة (فارس/قاتل/ساحر). `lab/` = 3 كاردات اختيار + تجربة الـ33 clip على الموديل اللي مختار.
- التحقق: `tsc --noEmit` ناجح؛ 33/33 clip كيشتغلو بلا أخطاء console؛ 3 موديلات كتحمّل (22 عظمة لكل واحد؛ الطول 1.72–1.80م)؛ `Throw` و`Spell cast` و`Sword slash A` تأكدو بصرياً؛ one-shot كيرجع لـIdle أوتوماتيك.
- الملفات: `src/anim/fikitAnim.ts`، `src/gameplay/classes/{ClassDef,knight,assassin,mage,index}.ts`، `lab/index.html`، `lab/main.ts`.
- الحالة: ✅ واجد — كيتسنى بوابة Phase 0 باش نربطو الفئة بالـengine الجديد.

### opencode — تحليل حزم fikit الجديدة (الوعل، المينوتور، عرين التنين)
- القرار: فحص شامل للـ3 حزم الجداد اللي زاد المستخدم، بقياسات من الـGLB (عظام/مثلثات/clips/أحجام) بدل ما نعتمد على الوصف.
- النتيجة: **المينوتور** عندو بالضبط نفس 22 عظمة Mixamo → كل الـ33 clip كتخدم عليه (زعيم جاهز). **الوعل** 26 عظمة، 2,844 triangle، draw call واحد، Idle/Walk/Run. **Dragons Lair** = 62 قطعة: 4 تنانين بالغين (11–14م) + 4 صغار، 4 NPCs بشر (22 + 9 عظام وجه، الـclips ديالنا كتخدم على الجسم)، ≈45 prop + 12 prop متحرك. `scene.glb` (19MB) و`terrain.glb` ما كنحتاجوهش.
- الملفات: `docs/NEW-ASSET-PACKS.md` (جديد).
- الحالة: ✅ التحليل كمل؛ ⏸️ النسخ لـ`public/` وربطهم كيتسنى موافقة المستخدم.

### opencode — إدخال المينوتور والوعل + مختبر المخلوقات
- القرار: حسب اختيار المستخدم ("أخف حاجة")، دخلنا غير المينوتور والوعل دابا؛ التنين وNPCs وprops تأجّلو للمرحلة 5.
- النتيجة: نسخ `minotaur-base.glb` و`alpine-ibex-base.glb` لـ`public/assets/creatures/` مع `LICENSE-polyfork.txt` (CC BY 4.0). صفحة `lab/creatures.html` كتحمّل الجوج: المينوتور كيتحرك بـ`combat.json` (22 عظمة، 4,955 مثلث، toggle للفأس)، والوعل بـclips المدمجين (26 عظمة، 2,844 مثلث).
- التحقق: `tsc` ناجح؛ **33/33 clip** على المينوتور بلا أخطاء console؛ الوعل Idle/Walk/Run كيخدمو؛ الجوج كيبانو مزيان فـ3D.
- الملفات: `public/assets/creatures/*`، `lab/creatures.html`، `lab/creatures.ts`، تحديث `docs/NEW-ASSET-PACKS.md`.
- الحالة: ✅ واجد للاستعمال فـ المرحلة 4/5 (أعداء/حيوانات).

### opencode — Phase 0: Refactor + Zones (2026-12-02)
- القرار: تنفيذ الشق ديال refactor + Zones من Phase 0 بطلب صريح من المستخدم، بلا تبديل فـ الجغرافيا ولا RNG.
- النتيجة:
  - `src/world/islandGeography.ts`: outline/sand/regions/`zoneAt` — مصدر واحد بدل النسخ inline.
  - `src/world/zones.ts`: 6 zones (beach/forest/plains/farm/volcano/house) + danger/terrain + 13 landmark + bounds.
  - `src/gameplay/enemies/stats.ts`: `ENEMY_STATS` + `EnemyKind` منقولين بلا أي تبديل.
  - `IslandEngine` ولّى كيستعمل wrappers على نفس الدوال؛ ما تبدلش حتى call order.
- التحقق:
  - `npm run verify:zones` → outline delta `1.42e-14`، **2,812/2,812 خلية**، **13/13 anchor**، 0 اختلاف.
  - manifest diff قبل/بعد → `match`، **5,270 instanced** مطابقين، **421 entity** بنفس IDs/home، **7,346 placement** بلا حذف/زيادة.
  - `npx tsc --noEmit` ✅.
- الملفات: `src/world/*`، `src/gameplay/enemies/stats.ts`، `src/game/IslandEngine.ts`، `scripts/verify-zones.ts`، `scripts/compare-island-manifests.mjs`، `docs/ZONES.md`، `docs/REFACTOR-PHASE0.md`، `package.json`.
- الحالة: ✅ geography + enemies + zones؛ ⏳ إعادة كتابة `initScene` مؤجلة لـPhase 2.

### opencode — Phase 0: قياس بعد الـ refactor + منصة Android
- القرار: 3 جولات PC نظيفة بعد الـ refactor + تجهيز صفحة قياس للهاتف.
- النتيجة: **44.99 / 44.90 / 46.30 FPS**، median 16.7 ms، p95 33.4 ms فـ الثلاثة، draw calls 342–361، triangles ~401k. المقارنة مع baseline قبل الـ refactor: p95/median/draw calls نفسهم → **بلا regression**.
- Android: ما كاينش هاتف موصول (`adb devices` خاوي)، فما كاينش قياس حقيقي. الصفحة `lab/benchmark.html` واجدة: كتشغّل 3×60s أوتوماتيكياً، كتخبّي الـ panel أثناء القياس، وكتنزّل JSON واحد.
- الملفات: `docs/performance/pc-run-post-refactor-{1,2,3}.json`، `docs/performance/CAPTURE-POST-REFACTOR-2026-12-02.md`، `lab/benchmark.html`.
- الحالة: ✅ PC post-refactor؛ ⏳ Android 3×60s كيتسنى الهاتف الحقيقي.

### opencode — اختيار الفئة عند الدخول (2026-12-02)
- القرار: حسب اختيار المستخدم، ربطنا الفئات الـ3 باللعبة الحالية: اللاعب كيختار فئتو أول ما يدخل، والاختيار نهائي فـ الحفظ.
- النتيجة:
  - مودال `classSelect` بـ3 كاردات (فارس/قاتل/ساحر) مع السلاح والمكافآت والـUltimate، ومقفول بلا إغلاق.
  - `store.chooseStartingClass()` بلا شرط المستوى 20: كيثبّت `playerClass` + `weaponType` + `classGear` + `respecSkills`.
  - `FikitHeroSkin` فـ `fikitHero.ts`: موديل/سلاح/backpack/scale لكل فئة بدل `human-warrior` الثابت.
  - `IslandEngine.syncHeroSkin()` كيعاود يركّب الموديل ملي كتتبدّل الفئة، مع token باش يتلغى التحميل القديم.
- التحقق: `tsc` ✅، `build` ✅، `verify:zones` ✅ (2,812 خلية)؛ الفئات 3/3 كيحمّلو الـGLB الصحيح وكيثبتو بعد reload؛ HUD والمهارات والمانا كيتبدّلو؛ 0 console errors.
- الملفات: `docs/CLASS-ENTRY.md`، `src/game/{types,store,fikitHero,IslandEngine}.ts`، `src/components/GameModal.tsx`.
- الحالة: ✅ slice ديال Phase 3 واجد؛ ⏳ clips القتال مازال؛ ⏳ Android 3×60s كيتسنى الهاتف.

---

## قرارات مفتوحة (مازال ما تحسمتش)

| القرار | الخيارات | المسؤول |
|---|---|---|
| قياس Android على الهاتف | حل `http://<ip>:3000/lab/benchmark.html` ودوس البدء | المستخدم |

**محسوم:** الفئات (فارس/قاتل/ساحر)، القوس (تحيّد)، موديل الساحر (`human-mage`)، شاشة الاختيار (3 كاردات)، أصول Fikit، ودعم العربية والإنجليزية.

---

## قواعد التعاون

1. **ما نمسّوش نفس الملفات فنفس الوقت.**
   - codex: `IslandEngine.ts` (terrain/regions)، `data.ts` (الخريطة/الموارد).
   - opencode: `components/`، `fikitHero.ts`، `fikitAnim.ts`، شاشة الفئات.
2. كل تعديل = commit صغير + سطر هنا.
3. إلا تبدّل قرار من الجدول، تحدّث الجدول + زيد سطر فـ السجل.
4. الجزيرة مرجع ثابت: أي تغيير فـ `seed` ولا `terrain` ممنوع بلا موافقة صريحة.
