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
- الحالة: 🟡 الكود والـvalidation كملو؛ خاص runtime capture حقيقي من browser باش يتولد `docs/island-runtime-manifest.json` ويتأكد تطابق الـbaseline.

---

## قرارات مفتوحة (مازال ما تحسمتش)

| القرار | الخيارات | المسؤول |
|---|---|---|
| أنيميشن القوس | `Throw` (سريع) / UAL1 bow clips (أحسن) | opencode |
| موديل الساحر | `hooded-staff-acolyte` / `human-mage` / `elf-mage` | المستخدم |
| شاشة الاختيار | 3 كاردات / معاينة 3D حيّة | المستخدم |
| طريقة إعادة البناء | architecture جديدة فـ نفس الريبو / refactor | المستخدم + codex |
| مقارنة اللعبة الأخرى | في انتظار الـ zip/path | المستخدم |

---

## قواعد التعاون

1. **ما نمسّوش نفس الملفات فنفس الوقت.**
   - codex: `IslandEngine.ts` (terrain/regions)، `data.ts` (الخريطة/الموارد).
   - opencode: `components/`، `fikitHero.ts`، `fikitAnim.ts`، شاشة الفئات.
2. كل تعديل = commit صغير + سطر هنا.
3. إلا تبدّل قرار من الجدول، تحدّث الجدول + زيد سطر فـ السجل.
4. الجزيرة مرجع ثابت: أي تغيير فـ `seed` ولا `terrain` ممنوع بلا موافقة صريحة.
