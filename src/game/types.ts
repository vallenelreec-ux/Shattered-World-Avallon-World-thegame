export type RegionId = 'forest' | 'plains' | 'farm' | 'volcano' | 'beach' | 'house';

export type ItemId =
  | 'wood'
  | 'palm_wood'
  | 'oak_wood'
  | 'pine_wood'
  | 'cedar_wood'
  | 'charred_wood'
  | 'avallon_wood'
  | 'stone'
  | 'ore'
  | 'herb'
  | 'meat'
  | 'hide'
  | 'water'
  | 's_lettuce'
  | 's_carrot'
  | 's_wheat'
  | 's_tomato'
  | 'lettuce'
  | 'carrot'
  | 'wheat'
  | 'tomato'
  | 'roast'
  | 'bread'
  | 'salad'
  | 'soup'
  | 'potion'
  | 'mana_potion';

export type ItemCategory = 'resource' | 'consumable' | 'seed';

export type CropId = 'lettuce' | 'carrot' | 'wheat' | 'tomato';

export type TreeTypeId =
  | 'leafy'
  | 'oak'
  | 'pine'
  | 'palm'
  | 'cedar'
  | 'burnt'
  | 'avallon';

export interface TreeTypeDef {
  id: TreeTypeId;
  nameAr: string;
  nameEn: string;
  tier: 1 | 2 | 3 | 4 | 5;
  requiredLevel: number;
  hp: number;
  minYield: number;
  maxYield: number;
  xp: number;
  woodItem: ItemId;
}

export type CraftId =
  | 'woodcutting'
  | 'mining'
  | 'herbalism'
  | 'skinning'
  | 'crafting'
  | 'cooking';

export type ProfessionId = CraftId | 'farming';

export interface CraftState {
  level: number;
  xp: number;
}

export interface ProfessionDef {
  id: ProfessionId;
  name: string;
  category: 'جمع' | 'إنتاج';
  desc: string;
  icon: string;
  tiers: [string, string, string, string, string];
}

export type GameViewMode = 'close' | 'wide';
export type GameLanguage = 'ar' | 'en';

export interface GameSettings {
  viewMode: GameViewMode;
  soundEnabled: boolean;
  language: GameLanguage;
  showJoystick: boolean;
}

export type WeaponId = 'sword' | 'bow' | 'staff';

export type ClassId =
  | 'adventurer'
  | 'knight'
  | 'berserker'
  | 'assassin'
  | 'hunter'
  | 'mage'
  | 'necromancer';

export type ResourceKind = 'aura' | 'mana';

export type ActiveSkillId =
  // Sword
  | 'slash'
  | 'whirl'
  | 'warcry'
  // Bow
  | 'piercing_arrow'
  | 'triple_shot'
  | 'backstep'
  // Staff
  | 'fireball'
  | 'frost_wave'
  | 'magic_shield'
  // General
  | 'dash'
  | 'selfheal'
  // Knight
  | 'shield_bash'
  | 'fortress'
  | 'holy_charge'
  // Berserker
  | 'blood_cleave'
  | 'blood_rage'
  | 'savage_leap'
  // Assassin
  | 'double_stab'
  | 'shadow_step'
  | 'throwing_dagger'
  | 'stealth'
  // Hunter
  | 'hunter_trap'
  | 'call_companion'
  | 'volley'
  // Mage
  | 'arcane_bolt'
  | 'pyroblast'
  | 'aether_barrier'
  // Necromancer
  | 'summon_skeleton'
  | 'bone_spear'
  | 'life_drain';

export type UltimateId =
  | 'shatter_earth'
  | 'earth_cleave'
  | 'fury_roar'
  | 'shadow_dance'
  | 'arrow_rain'
  | 'meteor'
  | 'army_of_dead';

export type QuestCategory = 'main' | 'side' | 'daily';

export type ObjectiveKind =
  | 'gather'
  | 'kill'
  | 'craft'
  | 'cook'
  | 'water'
  | 'harvest'
  | 'visit';

export interface QuestObjectiveDef {
  id: string;
  label: string;
  kind: ObjectiveKind;
  target: string;
  required: number;
}

export interface QuestReward {
  xp: number;
  gold: number;
  items?: Partial<Record<ItemId, number>>;
}

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  category: QuestCategory;
  giverId: NpcId;
  minLevel?: number;
  prereqQuestId?: string;
  isClassTrial?: boolean;
  objectives: QuestObjectiveDef[];
  reward: QuestReward;
}

export interface QuestProgressState {
  counts: Record<string, number>;
}

export type NpcId = 'elder' | 'salem' | 'arthur';

export interface NpcDef {
  id: NpcId;
  name: string;
  title: string;
  greeting: string;
  x: number;
  z: number;
  facing: number;
  robeColor: number;
  trimColor: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  resource: ResourceKind;
  resourceLabel: string;
  basicName: string;
  basicDesc: string;
  desc: string;
  range: number;
  basicGain: number;
  icon: string;
  starterSkills: [ActiveSkillId, ActiveSkillId, ActiveSkillId];
}

export type GearSlot = 'weapon' | 'helmet' | 'armor' | 'boots';
export type GearLine = 'physical' | 'magic';

export interface GearLoadout {
  weaponTier: number;
  helmetTier: number;
  armorTier: number;
  bootsTier: number;
  line: GearLine;
}

export interface TierGearSpec {
  tier: 1 | 2 | 3 | 4 | 5;
  minCraftLevel: number;
  nameAr: string;
  nameEn: string;
  colorHex: string;
  weaponAtk: number;
  helmetHp: number;
  helmetDef: number;
  armorHp: number;
  armorDef: number;
  bootsSpd: number;
  bootsDef: number;
  magicManaBonus: number;
  materialsAr: string;
  materialsEn: string;
}

export interface ClassDef {
  id: Exclude<ClassId, 'adventurer'>;
  name: string;
  englishName: string;
  icon: string;
  resource: ResourceKind;
  resourceLabel: string;
  preferredWeapon: WeaponId;
  identity: string;
  weaponName: string;
  ultimateId: UltimateId;
  ultimateName: string;
  ultimateDesc: string;
  classSkills: [ActiveSkillId, ActiveSkillId, ActiveSkillId];
  hpBonus: number;
  atkBonus: number;
  defBonus: number;
  critBonus: number;
  manaBonus: number;
  cdrBonus: number;
  speedBonus: number;
  accentHex: string;
  accentColor: number;
}

export interface SkillDef {
  id: ActiveSkillId;
  name: string;
  desc: string;
  owner: WeaponId | Exclude<ClassId, 'adventurer'> | 'general';
  cost: number;
  cooldownMs: number;
  maxRank: number;
  baseValue: number;
  perRankValue: number;
  icon: string;
}

export interface ChestSlot {
  id: ItemId;
  n: number;
}

export interface PlotState {
  id: string;
  c: CropId | null;
  g: number;
  w: boolean;
}

export interface GameSaveState {
  gold: number;
  items: Record<ItemId, number>;
  chest: (ChestSlot | null)[];
  cap: number;
  open: number;
  plots: PlotState[];
  well: number;
  xp: number; // Farming XP
  level: number; // Farming Level (1-50)
  crafts: Record<CraftId, CraftState>;
  gear: GearLoadout;
  eq: {
    sword?: boolean;
    boots?: boolean;
    classGear?: boolean;
  };
  buff: number;
  t: number;

  // Player Combat & Quest Progression
  playerLevel: number;
  playerXp: number;
  playerClass: ClassId;
  weaponType: WeaponId;
  weaponChosen: boolean;
  quickPocketItem: ItemId | null;
  skillPoints: number;
  skillRanks: Partial<Record<ActiveSkillId, number>>;
  equippedSkills: [ActiveSkillId, ActiveSkillId, ActiveSkillId];

  // Quest Tracking
  activeQuests: Record<string, QuestProgressState>;
  completedQuests: string[];
  dailyDate: string;
  dailyCompleted: string[];
  trackedQuestId: string | null;
  visitedRegions: RegionId[];
  settings: GameSettings;
}

export type ModalView =
  | null
  | { view: 'bag' }
  | { view: 'chest' }
  | { view: 'craft' }
  | { view: 'cook' }
  | { view: 'shop' }
  | { view: 'seed'; arg: number }
  | { view: 'quests' }
  | { view: 'skills' }
  | { view: 'settings' }
  | { view: 'classSelect' }
  | { view: 'weaponPicker' }
  | { view: 'npc'; arg: NpcId }
  | { view: 'classTrial' };

export interface HudSnapshot {
  save: GameSaveState;
  hp: number;
  maxHp: number;
  resource: number;
  maxResource: number;
  resourceKind: ResourceKind;
  ultCharge: number; // 0..100 dedicated 4th Ultimate gauge
  dead: boolean;
  hurtOpacity: number;
  indoors: boolean;
  region: RegionId;
  hint: string;
  fastMode: boolean;
  skillCooldowns: Partial<Record<ActiveSkillId, number>>;
  warcryBuffMs: number;
  shieldMs: number;
  stealthMs: number;
  summonCount: number;
  crouching: boolean;
  autoMode: boolean;
  interactPrompt: string | null;
  readyTurnInCount: number;
  availableQuestCount: number;
}
