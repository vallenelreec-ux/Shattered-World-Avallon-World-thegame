# Avallon World — Implementation Plan (Step 1)

## 1. Architecture & Data Flow

This milestone migrates the existing **جزيرة البداية** (Avallon World) Three.js prototype into a modular React + TypeScript + Three.js application and introduces the **Quest System**, **Player Leveling (Level 1–20 Cap)**, **Skill Points + 4th Ultimate Slot**, and the **Class Advancement Trial** for all 6 confirmed classes.

```
+-------------------------------------------------------------------+
|                        React HUD & Modals                         |
|  - Top Bars: HP, Fury/Charge, Player Level (1-20) & XP, Bag/Gold  |
|  - Quest Tracker + Minimap + Region/Status Hint + Action Prompts  |
|  - Combat Cluster: 3 Active Skills + 4th Ultimate Slot + Gather   |
|  - Sheets: Quests, NPC Dialogue, Skills, Class Trial, Bag/Farm    |
+---------------------------------+---------------------------------+
                                  | Subscriptions & Commands
                                  v
+-------------------------------------------------------------------+
|                    Game State & Progression Store                 |
|  - Player Stats (Level 1-20, XP, Skill Points/Ranks, Class)       |
|  - Quest Engine (Main / Side / Daily state & event listeners)     |
|  - Farm, Well, Chest, Craft, Cook, Shop & localStorage Save       |
+---------------------------------+---------------------------------+
                                  | Frame Loop / Events / Raycasts
                                  v
+-------------------------------------------------------------------+
|                    Three.js 3D Isometric Engine                   |
|  - Procedural Island (Forest, Plains, Farm, Volcano, Beach)       |
|  - Walkable House Interior, Animated Well, 9->24 Crop Plots       |
|  - Warrior Hero + Sword/Axe/Pickaxe + 6 Shadow Wolves + 3 NPCs    |
|  - WebGL Context Recovery, Occlusion Fading & Minimap Canvas      |
+-------------------------------------------------------------------+
```

**Data Flow**:
- **3D Engine -> Progression Store**: Enemy kills, resource node gathers, crop planting/watering/harvesting, crafting, cooking, region entry, and NPC interactions emit typed gameplay events (`kill`, `gather`, `craft`, `cook`, `harvest`, `visit`, `talk`) into the Quest & Leveling store.
- **Progression Store -> React HUD**: Reactive state snapshots update the minimal translucent RTL HUD overlays, pinned quest tracker, skill cooldowns/ranks, and modal sheets without re-creating the WebGL scene.
- **Persistence**: Uses client-side `localStorage` with backward-compatible migration from the existing prototype save key (`island-farm`) so existing farm plots, well level, chest contents, gold, and farming level carry over seamlessly alongside new player level, quest, and class data.

---

## 2. Core Prototype Migration (Feature Parity)

Every mechanic from the existing playable prototype will be preserved cleanly inside the TypeScript/Three.js engine:
- **Isometric Island & World**: Four distinct regions (`الغابة`, `السهول`, `المزرعة`, `أرض البركان`), starting beach (`الشاطئ`) with healing campfire, volcanic mountain with glowing lava & smoke plumes, instanced swaying grass/ferns/flowers/mushrooms, trees with felling + regrowth timers, ore/stone rocks, glowing herbs, and camera occlusion transparency behind trees, house walls, and volcano.
- **Walkable House Interior**: Seamless transition in/out of the farmhouse (`البيت`) containing the decorative bed & window, **Storage Chest** (`20 -> 80` slots, max stack `99`), **Crafting Table** (`سيف نحاسي`, `حذاء جلدي`), and **Cooking Oven** (`لحم مشوي`, `خبز`, `سلطة`, `حساء جزر`, `جرعة شفاء`).
- **Farm Management**: Animated **Well** (`30` capacity, regenerates `1/min`, draws `10` per use with animated bucket/rope/water ripples), **Market Stall** (`كشك السوق` for seeds & selling items), **9 -> 24 Crop Plots** (`خس`, `جزر`, `قمح`, `طماطم`) with offline time progression, and independent **Farming Profession Level (`1–50`)**.
- **Combat & Movement**: Procedural Warrior with animated skills & gathering tools, 6 patrolling/aggro Shadow Wolves with floating HP bars and loot drops (`ذهب، لحم، جلد`), shore respawn on defeat, tap/drag-to-move and click-to-target, plus desktop keyboard shortcuts (`WASD`/Arrows movement, `1–4` skills, `E` interact, `J` quests, `B` bag, `K` skills) and prototype helper controls (`إلى المزرعة`, `تسريع ×20`).

---

## 3. New Progression, Quests & Class Systems

### A. NPC Quest Givers in the 3D World
Three procedural friendly NPCs with floating status markers (`!` available, `?` ready to turn in) placed across the island:
1. **شيخ الشاطئ (مرشد البداية)** — Near the starting beach campfire; provides onboarding Main Quests (`جمع الموارد، قتال الذئاب الأولى، تجهيز المزرعة`).
2. **سالم المزارع** — Near the farm gate and market stall; offers Farming & Provision Side Quests and **Daily Quests**.
3. **المدرب آرثر** — Near the crossroads plaza toward the plains/forest border; offers optional Level 5 and Level 10 Combat Trial Quests and administers the **Level 20 Class Advancement Trial**.

### B. Quest System (Main, Side, Daily)
- **Main Quests (`رئيسية`)**: Guided progression chain from beach arrival -> gathering wood/stone/herbs -> crafting equipment & cooking food -> hunting Shadow Wolves -> reaching milestone levels (5, 10) -> completing the Level 20 Class Advancement Trial.
- **Side Quests (`جانبية`)**: Optional world & farm tasks (harvesting crops, filling water reserves, hunting wolf pelts, mining volcanic ore) with Gold, XP, and seed/potion rewards.
- **Daily Quests (`يومية`)**: Daily repeatable objectives tracked by calendar date (e.g., hunting 5 wolves, gathering 10 wood & 5 ore, harvesting 3 crops) granting bonus XP and Gold.
- **HUD & Dialogue UI**:
  - Compact pinned **Quest Tracker** overlay showing active tracked objectives live.
  - **NPC Dialogue Sheet** for accepting quests, reading story lines, and claiming rewards.
  - **Quest Log Modal** (`سجل المهام`) with tabs for Main, Side, Daily, and Completed quests.

### C. Player Leveling (Level 1–20 Cap) & Skill Points
- **Combat & Quest XP (`المستوى 1–20`)**: Separate from the Farming Level (`1–50`). Earned from slaying wolves and turning in quests. Leveling increases Max HP and base attack power.
- **Level 20 XP Cap**: Upon reaching Level 20, player XP locks until the **Class Advancement Trial** is completed.
- **Skill Points & 3 Active Slots + 4th Ultimate Slot**:
  - Player starts with `1` Skill Point at Level 1 and earns `+1` point every 3 levels (`7` total points at Level 20).
  - Skills panel (`المهارات`) lets players unlock/upgrade skills up to **Rank 3** and equip up to **3 Active Skills** (starting with Warrior/Adventurer skills: `ضربة قاطعة`, `دوران`, `صرخة حرب`, plus general `اندفاع` and `شفاء ذاتي`).
  - **Dedicated 4th Ultimate Slot**: Positioned prominently above/beside the 3 active skill buttons with its own charge/readiness indicator. At Level 20, completing the Class Trial refunds skill points and unlocks the chosen class's signature Ultimate.

### D. Level 20 Class Advancement Trial & 6 Confirmed Classes
At Level 20, the Trainer NPC unlocks the multi-stage **Class Advancement Trial** (`مهمة الفئة` — defeating Shadow Wolves, collecting volcanic ore & herbs, and proving combat mastery). Completing it opens the **6-Class Selection Chamber**:
1. **الفارس (Knight)** — الهالة — الدفاع والصمود — النهائية: *ضربة تشق الأرض*
2. **الهائج (Berserker)** — الهالة — يزداد قوة كلما نقصت صحته — النهائية: *زئير الغضب*
3. **القاتل (Assassin)** — الهالة — السرعة والضربات الحرجة — النهائية: *رقصة الظلال*
4. **الصياد (Hunter)** — الهالة — القوس والفخاخ والرفيق — النهائية: *مطر السهام*
5. **الساحر (Mage)** — المانا — ضرر المساحة — النهائية: *نيزك*
6. **مستدعي الأموات (Necromancer)** — المانا — استدعاء الهياكل العظمية — النهائية: *جيش الأموات*

Choosing a class permanently sets the player's class identity, displays the class badge and resource alignment (`الهالة` / `المانا`), applies starter class stat bonuses and visual weapon/aura accents, resets skill points for class allocation, and activates the class's **4th Ultimate skill**.

---

## 4. Verification Plan

1. **Build & Type Validation**: Run `npm run build` (`compile_applet`) and `tsc --noEmit` (`lint_applet`) to ensure strict TypeScript safety across Three.js scene modules, progression store, and React HUD components.
2. **Functional Gameplay Verification**: Verify smooth WebGL rendering and resizing, island movement & collision, gathering/wolf combat drops + XP gain, farm/well/chest/craft/cook persistence, Quest tracking/turn-ins across Main/Side/Daily tabs, Level 1–20 progression + Skill Point allocation, 4th Ultimate slot trigger, and the Level 20 Class Advancement Trial flow across all 6 classes.
