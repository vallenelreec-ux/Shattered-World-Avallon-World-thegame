# اختيار الفئة عند الدخول — ربط الفئات باللعبة الحالية

> **الهدف:** اللاعب كيختار وحدة من 3 فئات (فارس/قاتل/ساحر) **أول ما يدخل**، والاختيار كيبدّل الموديل، السلاح، المهارات، والـ HUD — بلا ما نمسّو الجزيرة ولا الـ RNG.

---

## 1. التجربة

1. أول تحميل للعبة (أو أي حفظ قديم عندو `playerClass: 'adventurer'`) → كيتفتح مودال **«اختر فئتك»**.
2. المودال فيه 3 كاردات: 🛡️ الفارس، 🗡️ القاتل، 🔮 الساحر.
3. الكارد كيعرض: الأيقونة، الاسم، الوصف، السلاح، المكافآت (+HP/+ATK/+DEF)، والـ Ultimate.
4. الاختيار **نهائي** فـ هاد الحفظ؛ المودال ما كيتسدّش بالخارج ولا بـ X.
5. بعد الاختيار: كيتحمّل `human-{class}.glb`، كيتخبّى الجسم الإجرائي، وكتتبدّل المهارات فوراً.

الحفظات القديمة اللي عندها فئة أصلاً (`knight`/`assassin`/`mage`) كتدخل مباشرة للموديل ديالها بلا مودال.

---

## 2. الربط التقني

| الطبقة | المصدر | الاستعمال |
|---|---|---|
| الموديل + السلاح + الأيقونة + accent | `src/gameplay/classes/*` | `ClassDef.modelUrl` / `weaponNode` / `icon` / `accent` |
| بونص الصحة/الهجوم/الدفاع + المهارات + الـ Ultimate | `src/game/data.ts` (`CLASSES`) | نفس نظام التقدم القديم — بلا تعديل فـ الأرقام |
| الحالة | `GameSaveState.playerClass` + `weaponType` + `weaponChosen` | `knight`/`assassin`/`mage` |

### التدفق

```
initScene()
  └─ playerClass === 'adventurer' → openModal({ view: 'classSelect' })
       └─ store.chooseStartingClass(id)
            ├─ playerClass = id
            ├─ weaponType = preferredWeapon (sword/sword/staff)
            ├─ weaponChosen = true ; eq.classGear = true
            ├─ respecSkills()
            └─ onWeaponChanged()
                 └─ IslandEngine.syncWeaponAndResource()
                      ├─ refreshClassAccent()
                      └─ syncHeroSkin()  → attachFikitHero(..., ClassDef)
```

`syncHeroSkin` محمي بـ `heroSkinKey` + `heroSkinToken`: إلا تبدّلت الفئة أثناء تحميل سابق، التحميل القديم كيتلغى بلا ما يخلّي موديلين.

---

## 3. الملفات

| الملف | التغيير |
|---|---|
| `src/game/types.ts` | `ModalView` زاد `classSelect` |
| `src/game/store.ts` | `chooseStartingClass()` — بلا شرط المستوى 20 |
| `src/game/fikitHero.ts` | `FikitHeroSkin` (modelUrl/weaponNode/backpack/scale) بدل موديل ثابت |
| `src/game/IslandEngine.ts` | `resolveHeroSkin()` + `syncHeroSkin()` + فتح المودال عند الدخول |
| `src/components/GameModal.tsx` | 3 كاردات + قفل الإغلاق + عنوان المودال |

### ملاحظات

- `attachFikitHero` بقا كيقبل `WeaponId` للتوافق، ولكن موديلات الفئات كتستعمل `weaponNode` ثابت (السلاح مركّب فـ الـGLB).
- الـ backpack كيتحمّل غير مع الموديل القديم `human-warrior` (fallback)، ماشي مع الفئات.
- فئة `adventurer` ما كتحمّلش الموديل ديالها فـ البداية باش ما نطلبوش `human-warrior.glb` بلا فائدة؛ المودال كيتحمّل بعد الاختيار.
- نظام «اختبار الفئة» القديم (المستوى 20، 6 فئات) بقا فـ الكود كمرجع، ولكن ما بقاش كيتفتح حيت الفئة كتختار قبل.

---

## 4. التحقق

| الفحص | النتيجة |
|---|---|
| `npx tsc --noEmit` | ✅ |
| `npm run build` | ✅ (1,188 kB / 328 kB gzip) |
| `npm run verify:zones -- docs/island-runtime-manifest.json` | ✅ 2,812 خلية، 0 اختلاف |
| كاردات المودال | ✅ 3/3 كيبانو، بلا زر إغلاق |
| الفارس | ✅ `knight` + `human-knight.glb` + `shield_bash/fortress/holy_charge` |
| القاتل | ✅ `assassin` + `human-assassin.glb` + `double_stab/shadow_step/stealth` |
| الساحر | ✅ `mage` + `human-mage.glb` + `arcane_bolt/pyroblast/aether_barrier` + مانا 140 |
| إعادة التحميل | ✅ الحفظ كيثبت، المودال الصحيح كيتحمّل، ما كايرجعش المودال |
| console errors | ✅ 0 |

**تحقق بصري:** الساحر كيبان فـ الجزيرة بالروب الأزرق والعصا، والـ HUD كيبين «الساحر» و140 مانا.

---

## 5. حدود معروفة

- ما كاينش 3D preview فـ الكاردات (متّفق عليه من قبل).
- الاختيار ما كيتغيّرش من داخل اللعبة؛ إلا بغينا respec/تغيير فئة من بعد، خاصنا نضيفو واجهة + قاعدة حفظ جديدة.
- الموديلات الثلاثة عندها Idle/Walk/Run مدمجين؛ clips القتال (33) مازال ما مربوطينش بـ`IslandEngine` — هاداك شغل Phase 3.
- موازنة الأرقام كتستعمل بونص `data.ts` القديم، ماشي `ClassDef.stats` (اللي كتوصف القيم المطلقة فـ المختبر). هادشي مقصود باش ما نبدلوش توازن اللعبة الحالي.

---

## 6. الخطوة الجاية

- ربط `combat.json` (33 clip) بـ`IslandEngine` فـ Phase 3: `light`/`heavy`/`skill1`/`skill2` على أحداث القتال.
- إضافة preview 3D اختياري فـ الكاردات من بعد.
- اختبار الهاتف الحقيقي (Android 3×60s) باقي بوابة Phase 0 المفتوحة.
