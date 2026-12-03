import * as THREE from 'three';
import {
  BEACH,
  CLASSES,
  CROPS,
  FARM,
  ITEMS,
  NPCS,
  PLOT_COST,
  ISLAND_MAX_RESOURCE_TIER,
  ROOM,
  SKILLS,
  TREE_TYPES,
  VOLCANO,
  WEAPONS,
} from './data';
import {
  createBossGolem,
  createCompanionWolf,
  createGoblin,
  createGolem,
  createMiniSkeleton,
  createNpcMesh,
  createStag,
  createWarrior,
  createWolf,
  type CompanionRig,
  type NpcRig,
  type WarriorRig,
  type WolfRig,
} from './models';
import { CombatVfxManager } from './vfx';
import { MobaNameplate } from './nameplates';
import { playSfx } from './sfx';
import { attachFikitHero, type FikitHeroSkin } from './fikitHero';
import {
  CLASS_BY_ID as PLAYABLE_CLASS_BY_ID,
  type ClassId as PlayableClassId,
} from '../gameplay/classes';
import {
  createIslandRuntimeManifest,
  downloadIslandRuntimeManifest,
  registerRuntimePlacement,
} from './islandRuntimeManifest';
import { createIslandBenchmarkRecorder, type IslandBenchmarkOptions } from './islandBenchmark';
import { makeId, resetIdCounter } from './ids';
import { tClass, tItem, tNpc, tr } from './i18n';
import { ENEMY_STATS, type EnemyKind } from '../gameplay/enemies/stats';
import {
  edgeRadius,
  insideBuildingAt,
  insideIslandAt,
  isSandAt,
  regionAt,
  zoneAt,
} from '../world/islandGeography';
import type { GameStore } from './store';
import type {
  ActiveSkillId,
  CropId,
  HudSnapshot,
  ItemId,
  ModalView,
  NpcId,
  RegionId,
  TreeTypeId,
} from './types';

interface SolidCircle {
  id: string;
  x: number;
  z: number;
  r: number;
  down?: number;
}

interface TreeObj extends SolidCircle {
  type: TreeTypeId;
  g: THREE.Group;
  m: THREE.Mesh;
  stump: THREE.Mesh;
  hp: number;
  down: number;
  shake: number;
  pending?: boolean;
}

interface NodeObj extends SolidCircle {
  kind: 'ore' | 'herb';
  res: 'ore' | 'stone' | 'herb';
  m: THREE.Mesh;
  hp: number;
  down: number;
  shake: number;
  s: number;
  pending?: boolean;
}

interface UsableTarget {
  id: string;
  x: number;
  z: number;
  reach: number;
  label: () => string;
  act: () => void;
  indoor: boolean;
}


interface WolfEntity {
  id: string;
  kind: EnemyKind;
  level: number;
  def: number;
  baseDmg: number;
  heavyDmg: number;
  xpReward: number;
  m: WolfRig;
  mats: Set<THREE.MeshStandardMaterial>;
  plate: MobaNameplate;
  home: { x: number; z: number };
  hp: number;
  maxHp: number;
  bossPhase: number;
  dead: number;
  flash: number;
  cool: number;
  hitIn: number;
  dmg: number;
  wander: { x: number; z: number } | null;
  wait: number;
  angry: boolean;
  slowUntil: number;
  stunUntil: number;
  lastCombatAt: number;
}

interface ChipParticle {
  id: string;
  m: THREE.Mesh;
  v: THREE.Vector3;
  life: number;
}

interface ProjectileEntity {
  id: string;
  mesh: THREE.Object3D;
  kind:
    | 'arrow'
    | 'pierce_arrow'
    | 'slow_arrow'
    | 'staff_bolt'
    | 'fireball'
    | 'arcane_bolt'
    | 'bone_spear'
    | 'throwing_dagger';
  x: number;
  z: number;
  vx: number;
  vz: number;
  dmg: number;
  radius: number;
  pierce: boolean;
  aoeRadius: number;
  slowMs: number;
  hitWolves: Set<WolfEntity>;
  life: number;
  isBasic: boolean;
  trailTimer?: number;
}

interface SkyStrikeEntity {
  id: string;
  mesh: THREE.Object3D;
  ring: THREE.Mesh;
  tx: number;
  tz: number;
  delay: number;
  totalDelay: number;
  radius: number;
  dmg: number;
  healOnHit: boolean;
}

interface HunterTrapEntity {
  id: string;
  mesh: THREE.Group;
  x: number;
  z: number;
  dmg: number;
  life: number;
}

interface SummonEntity {
  id: string;
  kind: 'skeleton' | 'wolf';
  rig: CompanionRig;
  life: number;
  cool: number;
  dmg: number;
}

interface PendingStrike {
  id: string;
  at: number;
  r: number;
  arc: number;
  n: number;
  ahead: number;
  healOnHit?: boolean;
  isBasic?: boolean;
  stunMs?: number;
  slowMs?: number;
  vfxColor?: number;
  vfxSlash?: {
    color: number;
    wide?: boolean;
    tilt?: number;
    scale?: number;
    spinSign?: number;
  };
  vfxRing?: number;
  vfxSpikes?: number;
  vfxShake?: number;
  knockback?: number;
}

export class IslandEngine {
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private store: GameStore;
  private onModalChange: (modal: ModalView) => void;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onWebGLError: (msg: string | null) => void;

  /** 1 = starting island (resource tiers 1-2), 2 = endgame island (tiers 3-5). */
  private islandIndex = 1;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private cam!: THREE.OrthographicCamera;
  private detachFikitHero: (() => void) | null = null;
  private heroSkinKey: string | null = null;
  private heroSkinToken = 0;
  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;
  private runtimeManifestExporter?: () => Promise<unknown>;
  private benchmarkRecorder?: ReturnType<typeof createIslandBenchmarkRecorder>;
  private benchmarkRunner?: (options?: IslandBenchmarkOptions) => Promise<unknown>;

  private hero!: WarriorRig;
  private heroPlate!: MobaNameplate;
  private marker!: THREE.Mesh;
  private wolves: WolfEntity[] = [];
  private npcs: { id: NpcId; rig: NpcRig; usable: UsableTarget }[] = [];
  private trees: TreeObj[] = [];
  private nodes: NodeObj[] = [];
  private solids: SolidCircle[] = [];
  private uses: UsableTarget[] = [];
  private usables: THREE.Object3D[] = [];
  private chips: ChipParticle[] = [];
  private projectiles: ProjectileEntity[] = [];
  private skyStrikes: SkyStrikeEntity[] = [];
  private traps: HunterTrapEntity[] = [];
  private summons: SummonEntity[] = [];
  private lavaPools: { id: string; x: number; z: number; r: number }[] = [];
  private lavaBurnTimer = 0;
  private vfx!: CombatVfxManager;
  private impactShake = 0;

  private hp = 100;
  private resource = 0;
  private ultCharge = 0;
  private lastCombatAt = -20000;
  private hurt = 0;
  private dead = 0;
  private busy = 0;
  private facing = Math.PI;
  private indoors = false;
  private snapCam = false;
  private fastMode = false;
  private crouching = false;
  private autoMode = false;
  private currentModal: ModalView = null;
  private currentUsable: UsableTarget | null = null;
  private hintText = 'تحرّك بعصا التحكم أو WASD · C للتسلل · T للوضع التلقائي';
  private lastRegion: RegionId | '' = '';
  private eatReadyAt = 0;
  private warcryUntil = 0;
  private bloodRageUntil = 0;
  private shieldUntil = 0;
  private shieldReduction = 0.55;
  private stealthUntil = 0;
  private skillCooldowns: Partial<Record<ActiveSkillId, number>> = {};

  private clock = 0;
  private lastFrame = 0;
  private wallTime = Date.now();
  private saveTimer = 0;
  private hudEmitTimer = 0;
  private hitAt = 0;
  private casting: ActiveSkillId | 'ultimate' | 'basic' | null = null;
  private hits: PendingStrike[] = [];

  private goal: { x: number; z: number } | null = null;
  private job:
    | TreeObj
    | NodeObj
    | WolfEntity
    | { x: number; z: number; use: UsableTarget }
    | null = null;
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private held = false;
  private downAt = 0;

  // Bindings for cleanup
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onVisibilityChangeBound: () => void;
  private onPointerUpBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  // World action helpers exposed to React
  private wellDraw = 0;
  private wellSplash = 0;
  private wellDrawnLevel = 0;
  private fetchWaterFn!: () => void;
  private spawnBurstFn!: (p: { x: number; z: number }, kind: 'herb' | 'water') => void;

  constructor(
    container: HTMLElement,
    store: GameStore,
    callbacks: {
      onModalChange: (modal: ModalView) => void;
      onHudUpdate: (snap: HudSnapshot) => void;
      onWebGLError: (msg: string | null) => void;
    }
  ) {
    this.container = container;
    this.store = store;
    this.onModalChange = callbacks.onModalChange;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onWebGLError = callbacks.onWebGLError;

    this.hp = this.store.getMaxHp();
    this.resource =
      this.store.getResourceKind() === 'mana' ? this.store.getMaxResource() : 0;
    this.wallTime = this.store.state.t || Date.now();
    this.store.advanceFarmTime(Math.max(0, (Date.now() - this.wallTime) / 1000));
    this.wallTime = Date.now();

    this.store.onSay = (msg) => {
      this.hintText = msg;
      this.emitHud();
    };
    this.store.onQuestBurst = (msg) => {
      this.hintText = msg;
      this.emitHud();
    };
    this.store.onPlayerHeal = (amount) => {
      this.hp = Math.min(this.store.getMaxHp(), this.hp + amount);
      this.emitHud();
    };
    this.store.onRestoreMana = (amount) => {
      this.resource = Math.min(this.store.getMaxResource(), this.resource + amount);
      this.emitHud();
    };
    this.store.onWeaponChanged = () => {
      this.syncWeaponAndResource();
    };
    this.store.onOpenClassTrial = () => {
      this.openModal({ view: 'classTrial' });
    };

    const resolveCode = (e: KeyboardEvent): string => {
      if (e.code && e.code !== 'Unidentified') return e.code;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'ص') return 'KeyW';
      if (k === 's' || k === 'س') return 'KeyS';
      if (k === 'a' || k === 'ش') return 'KeyA';
      if (k === 'd' || k === 'ي') return 'KeyD';
      if (k === 'q' || k === 'ض') return 'KeyQ';
      if (k === 'e' || k === 'ث') return 'KeyE';
      if (k === 'r' || k === 'ق') return 'KeyR';
      if (k === 'b') return 'KeyB';
      if (k === 'j') return 'KeyJ';
      if (k === 'k') return 'KeyK';
      if (k === ' ') return 'Space';
      return e.code || k;
    };

    this.onKeyDownBound = (e) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (this.currentModal) {
        // The entry class pick is permanent; Escape must not dismiss it.
        if (e.key === 'Escape' && this.currentModal.view !== 'classSelect') {
          this.closeModal();
        }
        return;
      }
      const code = resolveCode(e);
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          code
        )
      ) {
        e.preventDefault();
      }
      if (document.activeElement instanceof HTMLButtonElement) {
        document.activeElement.blur();
      }
      this.keys.add(code);
      if (e.repeat) return;

      const eq = this.store.state.equippedSkills;
      if (code === 'KeyQ') this.triggerBasicAttack();
      else if (code === 'Digit1') this.triggerSkill(eq[0]);
      else if (code === 'Digit2') this.triggerSkill(eq[1]);
      else if (code === 'Digit3') this.triggerSkill(eq[2]);
      else if (code === 'Digit4' || code === 'KeyR') this.triggerUltimate();
      else if (code === 'KeyE' || code === 'Space') this.triggerContextAction();
      else if (code === 'KeyC') this.toggleCrouch();
      else if (code === 'KeyT') this.toggleAutoMode();
      else if (code === 'KeyF') this.triggerQuickPocket();
      else if (code === 'KeyB') this.openModal({ view: 'bag' });
      else if (code === 'KeyJ') this.openModal({ view: 'quests' });
      else if (code === 'KeyK') this.openModal({ view: 'skills' });
    };
    this.onKeyUpBound = (e) => {
      this.keys.delete(resolveCode(e));
    };
    this.onBlurBound = () => {
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
      this.held = false;
    };
    this.onVisibilityChangeBound = () => {
      if (document.hidden) {
        this.keys.clear();
        this.joyX = 0;
        this.joyY = 0;
        this.held = false;
      }
    };
    this.onPointerUpBound = () => {
      this.held = false;
    };
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.onWebGLError('تم فقدان سياق الرسوميات (WebGL)، جارٍ الاستعادة…');
    };
    this.onContextRestoredBound = () => {
      this.onWebGLError(null);
    };

    this.initScene();

    if (import.meta.env.DEV && this.scene) {
      const exporter = async () => {
        const manifest = await createIslandRuntimeManifest({
          scene: this.scene,
          seed: 11,
          islandIndex: this.islandIndex,
          edge: (angle) => this.edge(angle),
          classify: (x, z) => zoneAt(x, z),
          anchors: this.getRuntimeManifestAnchors(),
          entities: this.getRuntimeManifestEntities(),
        });
        downloadIslandRuntimeManifest(manifest);
        return manifest;
      };
      this.runtimeManifestExporter = exporter;
      (window as Window & { __AVALLON_EXPORT_ISLAND_MANIFEST__?: typeof exporter })
        .__AVALLON_EXPORT_ISLAND_MANIFEST__ = exporter;

      this.benchmarkRecorder = createIslandBenchmarkRecorder(this.renderer);
      const benchmarkRunner = (options?: IslandBenchmarkOptions) =>
        this.benchmarkRecorder!.run(options);
      this.benchmarkRunner = benchmarkRunner;
      (window as Window & {
        __AVALLON_RUN_ISLAND_BENCHMARK__?: typeof benchmarkRunner;
      }).__AVALLON_RUN_ISLAND_BENCHMARK__ = benchmarkRunner;
    }

    // The class is picked at game entry and is permanent for that save.
    if (this.store.state.playerClass === 'adventurer') {
      this.openModal({ view: 'classSelect' });
    }
  }

  private getRuntimeManifestAnchors() {
    return [
      { id: 'beach_spawn', type: 'spawn', x: BEACH.x, z: BEACH.z },
      { id: 'elder', type: 'npc', x: NPCS.elder.x, z: NPCS.elder.z },
      { id: 'farm', type: 'landmark', x: FARM.x, z: FARM.z },
      { id: 'house', type: 'building', x: FARM.x - 4, z: FARM.z - 7 },
      { id: 'house_door', type: 'entrance', x: FARM.x - 4, z: FARM.z - 7 + 4.3 },
      { id: 'room', type: 'interior_anchor', x: ROOM.x, z: ROOM.z },
      { id: 'room_door', type: 'interior_entrance', x: ROOM.x + 1, z: ROOM.z + 3.2 },
      { id: 'well', type: 'landmark', x: FARM.x + 6, z: FARM.z + 2 },
      { id: 'farm_gate', type: 'entrance', x: FARM.x + 1, z: FARM.z + 15 },
      { id: 'salem', type: 'npc', x: NPCS.salem.x, z: NPCS.salem.z },
      { id: 'arthur', type: 'npc', x: NPCS.arthur.x, z: NPCS.arthur.z },
      { id: 'volcano', type: 'landmark', x: VOLCANO.x, z: VOLCANO.z },
    ];
  }

  private getRuntimeManifestEntities() {
    const classify = (x: number, z: number) => zoneAt(x, z);
    const vector = (v: THREE.Vector3) => ({ x: v.x, y: v.y, z: v.z });
    const euler = (v: THREE.Euler) => ({ x: v.x, y: v.y, z: v.z });
    const scale = (v: THREE.Vector3) => ({ x: v.x, y: v.y, z: v.z });
    const trees = this.trees.map((tree) => ({
      id: tree.id,
      type: 'tree',
      position: { x: tree.g.position.x, y: tree.g.position.y, z: tree.g.position.z },
      rotation: euler(tree.g.rotation),
      scale: scale(tree.g.scale),
      region: classify(tree.x, tree.z),
      properties: {
        treeType: tree.type,
        resource: TREE_TYPES[tree.type].woodItem,
        tier: TREE_TYPES[tree.type].tier,
        requiredLevel: TREE_TYPES[tree.type].requiredLevel,
        hp: TREE_TYPES[tree.type].hp,
        currentHp: tree.hp,
        radius: tree.r,
        depleted: Boolean(tree.down),
      },
    }));
    const resources = this.nodes.map((node) => ({
      id: node.id,
      type: node.kind === 'herb' ? 'herb' : 'resource-node',
      position: { x: node.m.position.x, y: node.m.position.y, z: node.m.position.z },
      rotation: euler(node.m.rotation),
      scale: scale(node.m.scale),
      region: classify(node.x, node.z),
      properties: {
        nodeKind: node.kind,
        resource: node.res,
        hp: node.hp,
        radius: node.r,
        depleted: Boolean(node.down),
      },
    }));
    const enemies = this.wolves.map((enemy) => ({
      id: enemy.id,
      type: 'enemy',
      position: { x: enemy.home.x, y: 0, z: enemy.home.z },
      runtimePosition: vector(enemy.m.position),
      rotation: euler(enemy.m.rotation),
      scale: scale(enemy.m.scale),
      region: classify(enemy.home.x, enemy.home.z),
      properties: {
        enemyKind: enemy.kind,
        level: enemy.level,
        maxHp: enemy.maxHp,
        currentHp: enemy.hp,
        homePositionIsPlacement: true,
      },
    }));
    const npcs = this.npcs.map(({ id, rig }) => ({
      id: `npc:${id}`,
      type: 'npc',
      position: vector(rig.position),
      rotation: euler(rig.rotation),
      scale: scale(rig.scale),
      region: classify(rig.position.x, rig.position.z),
    }));
    const lava = this.lavaPools.map((pool) => ({
      id: pool.id,
      type: 'lava-pool',
      position: { x: pool.x, y: 0, z: pool.z },
      region: classify(pool.x, pool.z),
      properties: { radius: pool.r },
    }));
    return [...trees, ...resources, ...enemies, ...npcs, ...lava];
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
  }

  public setVirtualKey(code: string, active: boolean): void {
    if (this.currentModal) {
      this.keys.clear();
      return;
    }
    if (active) this.keys.add(code);
    else this.keys.delete(code);
  }

  public setAnalogInput(sx: number, sy: number): void {
    if (this.currentModal || this.dead) {
      this.joyX = 0;
      this.joyY = 0;
      return;
    }
    const len = Math.hypot(sx, sy);
    if (len > 1) {
      this.joyX = sx / len;
      this.joyY = sy / len;
    } else if (len < 0.08) {
      this.joyX = 0;
      this.joyY = 0;
    } else {
      this.joyX = sx;
      this.joyY = sy;
    }
  }

  public toggleCrouch(): void {
    if (this.dead) return;
    this.crouching = !this.crouching;
    const lang = this.store.state.settings?.language;
    this.hintText = this.crouching
      ? tr(
          lang,
          'التسلل: سرعة 45%، مدى اكتشاف الأعداء 20%، وضربة مباغتة +25%',
          'Sneak: 45% movement speed, 20% enemy detection range, +25% ambush strike'
        )
      : tr(lang, 'الوقوف العادي', 'Standing');
    this.emitHud();
  }

  public toggleAutoMode(): void {
    const lang = this.store.state.settings?.language;
    if (this.dead || this.indoors) {
      this.autoMode = false;
      this.emitHud();
      return;
    }
    this.autoMode = !this.autoMode;
    if (!this.autoMode) {
      this.goal = null;
      this.job = null;
      if (this.marker) this.marker.visible = false;
      this.hintText = tr(lang, 'تم إيقاف الجمع التلقائي', 'AUTO mode disabled');
    } else {
      this.hintText = tr(
        lang,
        'الوضع التلقائي (AUTO): جمع الموارد القريبة والدفاع تلقائياً',
        'AUTO Mode: Gathering nearby resources & auto-defending'
      );
    }
    this.emitHud();
  }

  public triggerQuickPocket(): void {
    if (this.dead) return;
    const lang = this.store.state.settings?.language;
    const item = this.store.state.quickPocketItem;
    if (!item) {
      this.hintText = tr(
        lang,
        'اختر عنصراً للجيب السريع من الحقيبة',
        'Assign an item to Quick Pocket from your Bag'
      );
      this.emitHud();
      return;
    }
    if ((this.store.state.items[item] || 0) <= 0) {
      this.hintText = tr(lang, 'نفد العنصر في الجيب السريع', 'Quick Pocket item depleted');
      this.emitHud();
      return;
    }
    const ok = this.store.eatItem(item, this.canUsePotion());
    if (ok && (item === 'potion' || item === 'mana_potion')) {
      this.markPotionUsed();
    }
    this.emitHud();
  }

  public setModalState(modal: ModalView): void {
    this.currentModal = modal;
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.held = false;
    if (modal) {
      this.goal = null;
      this.job = null;
      this.autoMode = false;
      if (this.marker) this.marker.visible = false;
    } else if (this.renderer?.domElement) {
      this.renderer.domElement.focus({ preventScroll: true });
    }
    this.emitHud();
  }

  public openModal(modal: ModalView): void {
    this.setModalState(modal);
    this.onModalChange(modal);
  }

  public closeModal(): void {
    this.setModalState(null);
    this.onModalChange(null);
  }

  public canUsePotion(): boolean {
    return this.clock >= this.eatReadyAt;
  }

  public markPotionUsed(): void {
    this.eatReadyAt = this.clock + 30000;
  }

  public teleportToFarm(): void {
    if (this.dead) return;
    if (this.indoors) this.travel(false);
    this.hero.position.set(FARM.x + 1, 0, FARM.z + 6);
    this.goal = null;
    this.job = null;
    this.autoMode = false;
    this.marker.visible = false;
    this.snapCam = true;
    this.emitHud();
  }

  public toggleFastMode(): void {
    this.fastMode = !this.fastMode;
    this.hintText = this.fastMode
      ? 'تسريع الزرع والبئر ×20 (للتجربة)'
      : 'السرعة العادية';
    this.emitHud();
  }

  public triggerContextAction(): void {
    if (this.dead) return;
    if (this.currentUsable) {
      this.goal = null;
      this.job = null;
      this.autoMode = false;
      this.marker.visible = false;
      this.currentUsable.act();
      return;
    }
    if (!this.indoors) {
      const h = this.hero.position;
      let best: TreeObj | NodeObj | null = null;
      let bd = 6.5;
      let lockedBest: TreeObj | null = null;
      let lockedDist = Infinity;
      for (const t of this.trees) {
        if (t.down) continue;
        const d = Math.hypot(t.x - h.x, t.z - h.z);
        if (this.canChopTree(t.type)) {
          if (d < bd) {
            bd = d;
            best = t;
          }
        } else if (d < lockedDist) {
          lockedDist = d;
          lockedBest = t;
        }
      }
      for (const n of this.nodes) {
        if (n.down) continue;
        const d = Math.hypot(n.x - h.x, n.z - h.z);
        if (d < bd) {
          bd = d;
          best = n;
        }
      }
      if (best) {
        this.job = best;
        this.goal = { x: best.x, z: best.z };
        this.marker.position.set(best.x, 0.05, best.z);
        this.marker.visible = true;
      } else if (lockedBest) {
        this.hintText = this.treeLockMessage(lockedBest.type);
        this.emitHud();
      }
    }
  }

  public triggerGather(kind: 'tree' | 'ore' | 'herb'): void {
    if (this.dead || this.indoors) return;
    const h = this.hero.position;
    let best: TreeObj | NodeObj | null = null;
    let bd = 24;
    let lockedBest: TreeObj | null = null;
    let lockedDist = Infinity;
    if (kind === 'tree') {
      for (const t of this.trees) {
        if (t.down) continue;
        const d = Math.hypot(t.x - h.x, t.z - h.z);
        if (this.canChopTree(t.type)) {
          if (d < bd) {
            bd = d;
            best = t;
          }
        } else if (d < lockedDist) {
          lockedDist = d;
          lockedBest = t;
        }
      }
    } else {
      for (const n of this.nodes) {
        if (n.down || n.kind !== kind) continue;
        const d = Math.hypot(n.x - h.x, n.z - h.z);
        if (d < bd) {
          bd = d;
          best = n;
        }
      }
    }
    const lang = this.store.state.settings?.language;
    const noneMsgs = {
      tree: tr(lang, 'لا توجد أشجار قريبة', 'No trees nearby'),
      ore: tr(lang, 'لا توجد صخور قريبة', 'No ore nodes nearby'),
      herb: tr(lang, 'لا توجد أعشاب قريبة', 'No herbs nearby'),
    };
    if (!best) {
      this.hintText =
        kind === 'tree' && lockedBest
          ? this.treeLockMessage(lockedBest.type)
          : noneMsgs[kind];
      this.emitHud();
      return;
    }
    this.job = best;
    this.goal = { x: best.x, z: best.z };
    this.marker.position.set(best.x, 0.05, best.z);
    this.marker.visible = true;
  }

  private getWoodcuttingLevel(): number {
    return this.store.state.crafts.woodcutting?.level || 1;
  }

  private canChopTree(type: TreeTypeId): boolean {
    return this.getWoodcuttingLevel() >= TREE_TYPES[type].requiredLevel;
  }

  private treeLockMessage(type: TreeTypeId): string {
    const def = TREE_TYPES[type];
    const lang = this.store.state.settings?.language;
    return tr(
      lang,
      `تحتاج مستوى ${def.requiredLevel} في قطع الخشب لقطع ${def.nameAr}`,
      `Requires Woodcutting Lv ${def.requiredLevel} to chop ${def.nameEn}`
    );
  }

  private spawnProjectile(opts: {
    kind: ProjectileEntity['kind'];
    x: number;
    z: number;
    angle: number;
    speed: number;
    dmg: number;
    radius?: number;
    pierce?: boolean;
    aoeRadius?: number;
    slowMs?: number;
    life?: number;
    isBasic?: boolean;
  }): void {
    if (!this.scene) return;
    const g = new THREE.Group();
    if (opts.kind === 'arrow' || opts.kind === 'pierce_arrow' || opts.kind === 'slow_arrow') {
      const col =
        opts.kind === 'pierce_arrow'
          ? 0xffd45e
          : opts.kind === 'slow_arrow'
          ? 0x63cf77
          : 0xffe4b8;
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 1.0, 5),
        new THREE.MeshBasicMaterial({ color: col })
      );
      shaft.rotation.x = Math.PI / 2;
      g.add(shaft);
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.24, 4),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.55;
      g.add(tip);
    } else if (opts.kind === 'bone_spear') {
      const spear = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 1.2, 5),
        new THREE.MeshBasicMaterial({ color: 0xd8f5e6 })
      );
      spear.rotation.x = Math.PI / 2;
      g.add(spear);
    } else if (opts.kind === 'throwing_dagger') {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.07, 0.5),
        new THREE.MeshBasicMaterial({ color: 0xc9a3ff })
      );
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.2, 4),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.34;
      const guard = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.05, 0.06),
        new THREE.MeshBasicMaterial({ color: 0x9b6bff })
      );
      guard.position.z = -0.12;
      g.add(blade, tip, guard);
    } else {
      const isFire = opts.kind === 'fireball';
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(isFire ? 0.28 : 0.22),
        new THREE.MeshBasicMaterial({
          color: isFire ? 0xff6a1f : 0x43b9f5,
        })
      );
      g.add(orb);
    }
    g.position.set(opts.x, 1.15, opts.z);
    g.rotation.y = opts.angle;
    this.scene.add(g);

    const muzzleColor =
      opts.kind === 'fireball'
        ? 0xff6a1f
        : opts.kind === 'pierce_arrow'
        ? 0xffd45e
        : opts.kind === 'slow_arrow'
        ? 0x63cf77
        : opts.kind === 'bone_spear'
        ? 0x9cf0d1
        : opts.kind === 'throwing_dagger'
        ? 0xb788ff
        : opts.kind === 'arcane_bolt' || opts.kind === 'staff_bolt'
        ? 0x43b9f5
        : 0xffe4b8;
    if (this.vfx) {
      this.vfx.spawnShockwave(opts.x, opts.z, muzzleColor, {
        y: 1.1,
        startScale: 0.16,
        endScale: 0.85,
        duration: 190,
        opacity: 0.8,
        thin: true,
      });
      this.vfx.spawnSparks(opts.x, 1.15, opts.z, muzzleColor, 4, {
        speed: 0.005,
        upBias: 0.001,
        gravity: 0.000008,
        scale: 0.7,
        duration: 210,
      });
    }

    this.projectiles.push({
      id: makeId('projectile'),
      mesh: g,
      kind: opts.kind,
      x: opts.x,
      z: opts.z,
      vx: Math.sin(opts.angle) * opts.speed,
      vz: Math.cos(opts.angle) * opts.speed,
      dmg: opts.dmg,
      radius: opts.radius ?? 0.9,
      pierce: Boolean(opts.pierce),
      aoeRadius: opts.aoeRadius ?? 0,
      slowMs: opts.slowMs ?? 0,
      hitWolves: new Set(),
      life: opts.life ?? 1100,
      isBasic: Boolean(opts.isBasic),
      trailTimer: 0,
    });
  }

  private spawnSkyStrike(opts: {
    tx: number;
    tz: number;
    delay: number;
    radius: number;
    dmg: number;
    isMeteor?: boolean;
    healOnHit?: boolean;
  }): void {
    if (!this.scene) return;
    const color = opts.isMeteor ? 0xff5a14 : 0x63cf77;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(opts.radius * 0.78, opts.radius, 28),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(opts.tx, 0.08, opts.tz);
    this.scene.add(ring);

    const mesh = new THREE.Mesh(
      opts.isMeteor
        ? new THREE.DodecahedronGeometry(0.95, 0)
        : new THREE.ConeGeometry(0.22, 1.4, 5),
      new THREE.MeshBasicMaterial({ color: opts.isMeteor ? 0xff8a24 : 0xd2ff7a })
    );
    if (!opts.isMeteor) mesh.rotation.x = Math.PI;
    mesh.position.set(opts.tx, 14, opts.tz);
    this.scene.add(mesh);

    this.skyStrikes.push({
      id: makeId('strike'),
      mesh,
      ring,
      tx: opts.tx,
      tz: opts.tz,
      delay: opts.delay,
      totalDelay: opts.delay,
      radius: opts.radius,
      dmg: opts.dmg,
      healOnHit: Boolean(opts.healOnHit),
    });
  }

  private spawnHunterTrap(x: number, z: number, dmg: number): void {
    if (!this.scene) return;
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.58, 12),
      new THREE.MeshBasicMaterial({
        color: 0x63cf77,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    g.add(ring);
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18),
      new THREE.MeshBasicMaterial({ color: 0xffd45e })
    );
    core.position.y = 0.14;
    g.add(core);
    g.position.set(x, 0, z);
    this.scene.add(g);
    this.traps.push({ id: makeId('trap'), mesh: g, x, z, dmg, life: 22000 });
    this.vfx?.spawnShockwave(x, z, 0x63cf77, {
      y: 0.1,
      startScale: 0.3,
      endScale: 1.35,
      duration: 340,
      opacity: 0.85,
    });
  }

  private spawnSummon(kind: 'skeleton' | 'wolf', dmg: number, durationMs: number): void {
    if (!this.scene) return;
    if (kind === 'wolf') {
      // Max 1 Spirit Wolf companion at a time
      for (let i = this.summons.length - 1; i >= 0; i--) {
        if (this.summons[i].kind === 'wolf') {
          this.scene.remove(this.summons[i].rig);
          this.summons.splice(i, 1);
        }
      }
    } else {
      // Max 3 skeletons
      const existing = this.summons.filter((s) => s.kind === 'skeleton');
      if (existing.length >= 3) {
        const oldestIdx = this.summons.findIndex((s) => s.kind === 'skeleton');
        if (oldestIdx >= 0) {
          this.scene.remove(this.summons[oldestIdx].rig);
          this.summons.splice(oldestIdx, 1);
        }
      }
    }

    const rig = kind === 'wolf' ? createCompanionWolf() : createMiniSkeleton();
    const a = this.facing + (Math.random() - 0.5) * 1.4;
    const sx = this.hero.position.x + Math.sin(a) * 1.5;
    const sz = this.hero.position.z + Math.cos(a) * 1.5;
    rig.position.set(sx, 0, sz);
    this.scene.add(rig);
    this.summons.push({
      id: makeId('summon'),
      kind,
      rig,
      life: durationMs,
      cool: 400,
      dmg,
    });

    const sumColor = kind === 'wolf' ? 0x63cf77 : 0x3ce0a3;
    this.vfx?.spawnShockwave(sx, sz, sumColor, {
      y: 0.12,
      startScale: 0.3,
      endScale: 1.9,
      duration: 450,
      opacity: 0.9,
    });
    this.vfx?.spawnAuraPillar(sx, sz, sumColor, {
      scale: 0.45,
      endScale: 1.0,
      duration: 480,
      opacity: 0.6,
    });
  }

  private spawnBurstColor(x: number, z: number, colorHex: number, count = 8): void {
    if (!this.scene) return;
    this.vfx?.spawnSparks(x, 0.9, z, colorHex, count, {
      speed: 0.0085,
      upBias: 0.0045,
      scale: 1.05,
      duration: 440,
    });
  }

  public syncWeaponAndResource(): void {
    if (this.hero) {
      this.hero.userData.setWeaponType(this.store.state.weaponType);
    }
    this.refreshClassAccent();
    this.syncHeroSkin();
    this.resource =
      this.store.getResourceKind() === 'mana' ? this.store.getMaxResource() : 0;
    this.emitHud();
  }

  /** Model/weapon rig for the selected class; adventurer keeps the legacy hero. */
  private resolveHeroSkin(): { key: string; skin: FikitHeroSkin } {
    const cls = this.store.getClassDef();
    const playable = cls
      ? PLAYABLE_CLASS_BY_ID[cls.id as PlayableClassId]
      : undefined;
    if (playable) {
      return {
        key: playable.id,
        skin: {
          modelUrl: playable.modelUrl,
          weaponNode: playable.weaponNode,
          backpack: false,
          scale: playable.scale,
          clips: playable.clips,
        },
      };
    }
    return {
      key: 'adventurer',
      skin: {
        modelUrl: '/assets/characters/human-warrior.glb',
        backpack: true,
        scale: 1,
      },
    };
  }

  /**
   * (Re)attaches the animated hero skin for the current class. Safe to call
   * before the first load and after a class pick; stale loads are discarded.
   */
  public syncHeroSkin(force = false): void {
    if (!this.hero || !this.scene) return;
    const { key, skin } = this.resolveHeroSkin();
    if (!force && this.heroSkinKey === key) return;
    this.heroSkinKey = key;
    const token = ++this.heroSkinToken;
    this.detachFikitHero?.();
    this.detachFikitHero = null;
    void attachFikitHero(
      this.hero,
      this.scene,
      () => this.store.state.weaponType,
      skin
    ).then((detach) => {
      if (!detach) return;
      if (this.disposed || token !== this.heroSkinToken) detach();
      else this.detachFikitHero = detach;
    });
  }

  public triggerBasicAttack(explicitTarget?: WolfEntity): void {
    if (this.dead || this.indoors) return;
    if (this.busy > 0) return;

    const wDef = this.store.getWeaponDef();
    const target = explicitTarget || this.nearestWolf(Math.max(4.5, wDef.range + 1.5));
    if (target) {
      this.facing = Math.atan2(
        target.m.position.x - this.hero.position.x,
        target.m.position.z - this.hero.position.z
      );
    }

    this.casting = 'basic';
    this.hero.userData.cancel();
    this.hits.length = 0;
    this.lastCombatAt = this.clock;

    const baseDmg = 18 + Math.floor((this.store.state.playerLevel - 1) * 1.4);

    if (wDef.id === 'sword') {
      this.hero.userData.attack('slash');
      this.busy = 640;
      this.hits.push({ id: makeId('hit'),
        at: this.clock + 260,
        r: 2.4,
        arc: 1.45,
        n: baseDmg,
        ahead: 0.2,
        isBasic: true,
        vfxColor: 0xffc864,
        vfxSlash: { color: 0xffe4a8, tilt: 0.28, scale: 0.85 },
        knockback: 0.26,
      });
    } else if (wDef.id === 'bow') {
      this.hero.userData.attack('shoot');
      this.busy = 520;
      this.spawnProjectile({
        kind: 'arrow',
        x: this.hero.position.x + Math.sin(this.facing) * 0.6,
        z: this.hero.position.z + Math.cos(this.facing) * 0.6,
        angle: this.facing,
        speed: 0.023,
        dmg: baseDmg,
        isBasic: true,
      });
    } else {
      this.hero.userData.attack('cast');
      this.busy = 540;
      this.spawnProjectile({
        kind: 'staff_bolt',
        x: this.hero.position.x + Math.sin(this.facing) * 0.6,
        z: this.hero.position.z + Math.cos(this.facing) * 0.6,
        angle: this.facing,
        speed: 0.02,
        dmg: baseDmg,
        isBasic: true,
      });
    }
    this.emitHud();
  }

  public triggerSkill(skillId: ActiveSkillId): void {
    if (this.dead || this.indoors) return;
    const rank = this.store.state.skillRanks[skillId] || 0;
    if (rank <= 0) {
      this.hintText = 'افتح هذه المهارة أولاً من صفحة المهارات';
      this.emitHud();
      return;
    }
    if (this.busy > 0 && this.casting === skillId) return;
    if ((this.skillCooldowns[skillId] || 0) > 0) return;

    const def = SKILLS[skillId];
    if (this.resource < def.cost) {
      this.hintText =
        this.store.getResourceKind() === 'aura'
          ? `تحتاج ${def.cost} هالة (هاجم الذئاب لشحن الهالة)`
          : `المانا غير كافية (تحتاج ${def.cost} مانا)`;
      this.emitHud();
      return;
    }

    this.resource = Math.max(0, this.resource - def.cost);
    this.ultCharge = Math.min(100, this.ultCharge + 18);
    this.lastCombatAt = this.clock;
    playSfx('skill', this.store.state.settings?.soundEnabled ?? true);
    if (def.cooldownMs > 0) {
      const cdr = this.store.getCooldownReduction();
      this.skillCooldowns[skillId] = Math.round(def.cooldownMs * (1 - cdr));
    }

    this.hero.userData.cancel();
    this.hits.length = 0;
    this.casting = skillId;
    const near = this.nearestWolf(9.5);
    if (near) {
      this.facing = Math.atan2(
        near.m.position.x - this.hero.position.x,
        near.m.position.z - this.hero.position.z
      );
    }

    this.goal = null;
    this.job = null;
    this.marker.visible = false;

    const rankScale = def.baseValue + (rank - 1) * def.perRankValue;

    const dashForward = (dist: number) => {
      const tx = this.hero.position.x + Math.sin(this.facing) * dist;
      const tz = this.hero.position.z + Math.cos(this.facing) * dist;
      if (this.insideIsland(tx, tz, 1)) {
        this.hero.position.x = tx;
        this.hero.position.z = tz;
      }
    };

    switch (skillId) {
      // ── Sword ──
      case 'slash':
        this.hero.userData.attack('slash');
        this.busy = 820;
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 340,
          r: 2.5,
          arc: 1.5,
          n: rankScale,
          ahead: 0.1,
          vfxColor: 0xffd45e,
          vfxSlash: { color: 0xffd45e, tilt: 0.22, scale: 1.05 },
          vfxShake: 2.5,
          knockback: 0.42,
        });
        break;
      case 'whirl':
        this.hero.userData.attack('whirl');
        this.busy = 1700;
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0xffe07d, {
          y: 0.18,
          startScale: 0.5,
          endScale: 3.1,
          duration: 420,
          opacity: 0.85,
        });
        for (const [idx, at] of [380, 820, 1260].entries()) {
          this.hits.push({ id: makeId('hit'),
            at: this.clock + at,
            r: 2.85,
            arc: 4,
            n: rankScale,
            ahead: 0,
            vfxColor: 0xffb84d,
            vfxSlash: {
              color: idx % 2 === 0 ? 0xffd45e : 0x7fd8ff,
              wide: true,
              tilt: 0.04,
              scale: 1.15,
              spinSign: idx % 2 === 0 ? 1 : -1,
            },
            vfxRing: 0xffd45e,
            vfxShake: 2.2,
            knockback: 0.35,
          });
        }
        break;
      case 'warcry':
        this.hero.userData.attack('warcry');
        this.busy = 650;
        this.warcryUntil = this.clock + rankScale * 1000;
        this.ultCharge = Math.min(100, this.ultCharge + 10);
        this.hintText = 'صرخة حرب! ازدادت قوة هجومك +25%';
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0xffd45e, {
          y: 0.2,
          startScale: 0.4,
          endScale: 3.4,
          duration: 480,
          opacity: 0.95,
          thin: true,
        });
        this.vfx?.spawnAuraPillar(this.hero.position.x, this.hero.position.z, 0xffb84d, {
          scale: 0.7,
          endScale: 1.65,
          duration: 560,
          opacity: 0.65,
        });
        this.vfx?.spawnSparks(this.hero.position.x, 1.1, this.hero.position.z, 0xffd45e, 10, {
          orb: true,
          upBias: 0.007,
          gravity: 0.000004,
        });
        this.vfx?.spawnFloatingTextAt(
          this.hero.position.x,
          2.6,
          this.hero.position.z,
          '+25% هجوم!',
          '#ffd45e',
          1.1
        );
        this.impactShake = Math.max(this.impactShake, 2.5);
        break;

      // ── Bow ──
      case 'piercing_arrow':
        this.hero.userData.attack('shoot');
        this.busy = 520;
        this.spawnProjectile({
          kind: 'pierce_arrow',
          x: this.hero.position.x + Math.sin(this.facing) * 0.6,
          z: this.hero.position.z + Math.cos(this.facing) * 0.6,
          angle: this.facing,
          speed: 0.029,
          dmg: rankScale,
          pierce: true,
        });
        break;
      case 'triple_shot':
        this.hero.userData.attack('shoot');
        this.busy = 540;
        for (const offset of [-0.24, 0, 0.24]) {
          this.spawnProjectile({
            kind: 'arrow',
            x: this.hero.position.x + Math.sin(this.facing) * 0.6,
            z: this.hero.position.z + Math.cos(this.facing) * 0.6,
            angle: this.facing + offset,
            speed: 0.024,
            dmg: rankScale,
          });
        }
        break;
      case 'backstep': {
        this.hero.userData.attack('backstep');
        this.busy = 520;
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0xa8e8b4, {
          y: 0.14,
          startScale: 0.3,
          endScale: 1.8,
          duration: 320,
          opacity: 0.75,
        });
        dashForward(-3.0);
        this.spawnProjectile({
          kind: 'slow_arrow',
          x: this.hero.position.x + Math.sin(this.facing) * 0.5,
          z: this.hero.position.z + Math.cos(this.facing) * 0.5,
          angle: this.facing,
          speed: 0.025,
          dmg: rankScale,
          slowMs: 3500,
        });
        break;
      }

      // ── Staff ──
      case 'fireball':
        this.hero.userData.attack('cast');
        this.busy = 620;
        this.spawnProjectile({
          kind: 'fireball',
          x: this.hero.position.x + Math.sin(this.facing) * 0.6,
          z: this.hero.position.z + Math.cos(this.facing) * 0.6,
          angle: this.facing,
          speed: 0.021,
          dmg: rankScale,
          aoeRadius: 2.6,
        });
        break;
      case 'frost_wave':
        this.hero.userData.attack('cast');
        this.busy = 650;
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 240,
          r: 4.0,
          arc: 4,
          n: rankScale,
          ahead: 0,
          slowMs: 4000,
          vfxColor: 0x7fd8ff,
          vfxRing: 0x7fd8ff,
          vfxSpikes: 0xa6e7ff,
          vfxShake: 3.0,
          knockback: 0.45,
        });
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0x7fd8ff, {
          y: 0.18,
          startScale: 0.4,
          endScale: 4.1,
          duration: 420,
          opacity: 0.9,
          thin: true,
        });
        this.spawnBurstColor(this.hero.position.x, this.hero.position.z, 0x7fd8ff, 12);
        break;
      case 'magic_shield':
        this.hero.userData.attack('selfheal');
        this.busy = 540;
        this.shieldUntil = this.clock + rankScale * 1000;
        this.shieldReduction = 0.55;
        this.hintText = 'درع سحري! تقليل الضرر الوارد 55%';
        this.vfx?.spawnAuraPillar(this.hero.position.x, this.hero.position.z, 0x56ccf2, {
          scale: 0.75,
          endScale: 1.35,
          duration: 540,
          opacity: 0.7,
        });
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0x7fd8ff, {
          y: 0.5,
          startScale: 0.4,
          endScale: 2.2,
          duration: 380,
          opacity: 0.9,
          thin: true,
        });
        this.vfx?.spawnFloatingTextAt(
          this.hero.position.x,
          2.6,
          this.hero.position.z,
          'درع سحري!',
          '#6bd6ff',
          1.05
        );
        break;

      // ── General ──
      case 'dash':
        this.hero.userData.attack('dash');
        this.busy = 450;
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0x9bd8ff, {
          y: 0.16,
          startScale: 0.35,
          endScale: 1.9,
          duration: 280,
          opacity: 0.75,
        });
        dashForward(3.4);
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0xffffff, {
          y: 0.2,
          startScale: 0.35,
          endScale: 2.2,
          duration: 300,
          opacity: 0.85,
          thin: true,
        });
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 160,
          r: 2.4,
          arc: 2.5,
          n: rankScale,
          ahead: 0.4,
          vfxColor: 0x9bd8ff,
          vfxSlash: { color: 0xcbeaff, tilt: 0.12, scale: 0.95 },
          knockback: 0.4,
        });
        break;
      case 'selfheal':
        this.hero.userData.attack('selfheal');
        this.busy = 720;
        this.hp = Math.min(this.store.getMaxHp(), this.hp + rankScale);
        this.hintText = `شفاء ذاتي: +${rankScale} صحة`;
        this.vfx?.spawnAuraPillar(this.hero.position.x, this.hero.position.z, 0x45e696, {
          scale: 0.65,
          endScale: 1.45,
          duration: 560,
          opacity: 0.65,
          riseSpeed: 0.0028,
        });
        this.vfx?.spawnSparks(this.hero.position.x, 0.7, this.hero.position.z, 0x6bffb3, 12, {
          orb: true,
          upBias: 0.0075,
          gravity: 0.000003,
          duration: 540,
        });
        this.vfx?.spawnFloatingTextAt(
          this.hero.position.x,
          2.6,
          this.hero.position.z,
          `+${rankScale}`,
          '#45e696',
          1.2
        );
        break;

      // ── Knight ──
      case 'shield_bash':
        this.hero.userData.attack('skill1');
        this.busy = 700;
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 260,
          r: 2.6,
          arc: 1.7,
          n: rankScale,
          ahead: 0.2,
          stunMs: 2000,
          vfxColor: 0xffe066,
          vfxSlash: { color: 0xffe066, tilt: 0.05, scale: 1.0 },
          vfxRing: 0xffd45e,
          vfxShake: 3.2,
          knockback: 0.55,
        });
        break;
      case 'fortress':
        this.hero.userData.attack('skill2');
        this.busy = 620;
        this.shieldUntil = this.clock + rankScale * 1000;
        this.shieldReduction = 0.6;
        this.resource = Math.min(this.store.getMaxResource(), this.resource + 15);
        this.hintText = 'حصن الفارس! تقليل الضرر 60% وتعزيز الهالة';
        this.vfx?.spawnAuraPillar(this.hero.position.x, this.hero.position.z, 0xffd45e, {
          scale: 0.85,
          endScale: 1.55,
          duration: 580,
          opacity: 0.7,
        });
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0xffe49e, {
          y: 0.2,
          startScale: 0.4,
          endScale: 2.8,
          duration: 420,
          opacity: 0.9,
          thin: true,
        });
        this.vfx?.spawnFloatingTextAt(
          this.hero.position.x,
          2.6,
          this.hero.position.z,
          'حصن 60%',
          '#ffd45e',
          1.05
        );
        break;
      case 'holy_charge':
        this.hero.userData.attack('skill3');
        this.busy = 520;
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0xffd45e, {
          y: 0.16,
          startScale: 0.35,
          endScale: 2.1,
          duration: 320,
          opacity: 0.85,
        });
        dashForward(4.0);
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 170,
          r: 3.1,
          arc: 2.4,
          n: rankScale,
          ahead: 0.4,
          vfxColor: 0xffd45e,
          vfxRing: 0xffd45e,
          vfxSlash: { color: 0xffe99c, wide: true, tilt: 0.1, scale: 1.05 },
          vfxShake: 3.5,
          knockback: 0.6,
        });
        this.spawnBurstColor(this.hero.position.x, this.hero.position.z, 0xffd45e, 12);
        break;

      // ── Berserker ──
      case 'blood_cleave': {
        this.hero.userData.attack('slash');
        this.busy = 820;
        const missingRatio = 1 - this.hp / Math.max(1, this.store.getMaxHp());
        const dmg = Math.round(rankScale * (1 + missingRatio * 0.65));
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 320,
          r: 2.8,
          arc: 1.8,
          n: dmg,
          ahead: 0.2,
          vfxColor: 0xff4238,
          vfxSlash: { color: 0xff4c3b, wide: true, tilt: 0.34, scale: 1.15 },
          vfxShake: 3.6,
          knockback: 0.55,
        });
        break;
      }
      case 'blood_rage':
        this.hero.userData.attack('warcry');
        this.busy = 640;
        this.bloodRageUntil = this.clock + rankScale * 1000;
        this.hintText = 'ثورة الدم! +35% قوة هجوم';
        this.vfx?.spawnAuraPillar(this.hero.position.x, this.hero.position.z, 0xe0382e, {
          scale: 0.75,
          endScale: 1.8,
          duration: 560,
          opacity: 0.72,
        });
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0xff4c3b, {
          y: 0.2,
          startScale: 0.4,
          endScale: 3.5,
          duration: 460,
          opacity: 0.92,
          thin: true,
        });
        this.vfx?.spawnSparks(this.hero.position.x, 1.0, this.hero.position.z, 0xff5a4f, 12, {
          upBias: 0.007,
          duration: 480,
        });
        this.vfx?.spawnFloatingTextAt(
          this.hero.position.x,
          2.6,
          this.hero.position.z,
          'ثورة الدم +35%',
          '#ff6357',
          1.1
        );
        this.impactShake = Math.max(this.impactShake, 3.0);
        break;
      case 'savage_leap':
        this.hero.userData.attack('dash');
        this.busy = 550;
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0xe0463c, {
          y: 0.16,
          startScale: 0.3,
          endScale: 2.0,
          duration: 300,
          opacity: 0.85,
        });
        dashForward(4.2);
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 190,
          r: 3.3,
          arc: 4,
          n: rankScale,
          ahead: 0,
          vfxColor: 0xe0463c,
          vfxRing: 0xff5a36,
          vfxSpikes: 0xff6a3d,
          vfxShake: 4.5,
          knockback: 0.65,
        });
        this.spawnBurstColor(this.hero.position.x, this.hero.position.z, 0xe0463c, 12);
        break;

      // ── Assassin ──
      case 'double_stab':
        this.hero.userData.attack('skill1');
        this.busy = 700;
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 170,
          r: 2.4,
          arc: 1.5,
          n: Math.round(rankScale * 1.25),
          ahead: 0.2,
          vfxColor: 0xb788ff,
          vfxSlash: { color: 0xd0adff, tilt: 0.48, scale: 0.95, spinSign: 1 },
          knockback: 0.2,
        });
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 410,
          r: 2.4,
          arc: 1.5,
          n: Math.round(rankScale * 1.25),
          ahead: 0.2,
          vfxColor: 0xb788ff,
          vfxSlash: { color: 0xffe47a, tilt: -0.48, scale: 1.0, spinSign: -1 },
          vfxShake: 2.6,
          knockback: 0.35,
        });
        break;
      case 'shadow_step': {
        this.hero.userData.attack('skill2');
        this.busy = 480;
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0x9b6bff, {
          y: 0.2,
          startScale: 0.4,
          endScale: 2.0,
          duration: 300,
          opacity: 0.85,
        });
        this.vfx?.spawnSparks(this.hero.position.x, 1.0, this.hero.position.z, 0x9b6bff, 8, {
          orb: true,
          duration: 360,
        });
        const target = this.nearestWolf(10);
        if (target) {
          const tx = target.m.position.x - Math.sin(this.facing) * 1.1;
          const tz = target.m.position.z - Math.cos(this.facing) * 1.1;
          if (this.insideIsland(tx, tz, 1)) {
            this.hero.position.x = tx;
            this.hero.position.z = tz;
          }
        } else {
          dashForward(4.0);
        }
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 130,
          r: 2.6,
          arc: 4,
          n: rankScale,
          ahead: 0,
          vfxColor: 0xb788ff,
          vfxRing: 0x9b6bff,
          vfxSlash: { color: 0xc9a3ff, wide: true, tilt: 0.16, scale: 1.0 },
          vfxShake: 3.0,
        });
        this.spawnBurstColor(this.hero.position.x, this.hero.position.z, 0x9b6bff, 10);
        break;
      }
      case 'throwing_dagger':
        this.hero.userData.attack('skill3');
        this.busy = 520;
        this.spawnProjectile({
          kind: 'throwing_dagger',
          x: this.hero.position.x + Math.sin(this.facing) * 0.5,
          z: this.hero.position.z + Math.cos(this.facing) * 0.5,
          angle: this.facing,
          speed: 0.032,
          dmg: rankScale,
          pierce: true,
          slowMs: 2500,
        });
        break;
      case 'stealth':
        this.hero.userData.attack('selfheal');
        this.busy = 460;
        this.stealthUntil = this.clock + rankScale * 1000;
        this.wolves.forEach((w) => {
          w.angry = false;
        });
        this.hintText = 'تخفٍّ! ضربتك القادمة مضاعفة والذئاب لا تراك';
        this.vfx?.spawnAuraPillar(this.hero.position.x, this.hero.position.z, 0x8656eb, {
          scale: 0.65,
          endScale: 1.4,
          duration: 460,
          opacity: 0.65,
        });
        this.vfx?.spawnSparks(this.hero.position.x, 1.0, this.hero.position.z, 0xb788ff, 12, {
          orb: true,
          upBias: 0.005,
          duration: 480,
        });
        this.vfx?.spawnFloatingTextAt(
          this.hero.position.x,
          2.6,
          this.hero.position.z,
          'تخفٍّ ×2',
          '#c9a3ff',
          1.1
        );
        break;

      // ── Hunter ──
      case 'hunter_trap':
        this.hero.userData.attack('pick');
        this.busy = 480;
        this.spawnHunterTrap(
          this.hero.position.x + Math.sin(this.facing) * 1.5,
          this.hero.position.z + Math.cos(this.facing) * 1.5,
          rankScale
        );
        this.hintText = 'تم نصب فخ الصياد على الأرض';
        break;
      case 'call_companion':
        this.hero.userData.attack('warcry');
        this.busy = 640;
        this.spawnSummon('wolf', rankScale, 25000);
        this.hintText = 'لَبّى ذئب الروح نداءك للقتال!';
        break;
      case 'volley':
        this.hero.userData.attack('shoot');
        this.busy = 620;
        for (const offset of [-0.18, 0, 0.18]) {
          this.spawnProjectile({
            kind: 'pierce_arrow',
            x: this.hero.position.x + Math.sin(this.facing) * 0.6,
            z: this.hero.position.z + Math.cos(this.facing) * 0.6,
            angle: this.facing + offset,
            speed: 0.027,
            dmg: rankScale,
          });
        }
        break;

      // ── Mage ──
      case 'arcane_bolt':
        this.hero.userData.attack('skill1');
        this.busy = 520;
        this.spawnProjectile({
          kind: 'arcane_bolt',
          x: this.hero.position.x + Math.sin(this.facing) * 0.6,
          z: this.hero.position.z + Math.cos(this.facing) * 0.6,
          angle: this.facing,
          speed: 0.025,
          dmg: rankScale,
          aoeRadius: 2.2,
        });
        break;
      case 'pyroblast':
        this.hero.userData.attack('skill2');
        this.busy = 700;
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 240,
          r: 4.2,
          arc: 4,
          n: rankScale,
          ahead: 0,
          vfxColor: 0xff6a1f,
          vfxRing: 0xff5a14,
          vfxSpikes: 0xff8a24,
          vfxShake: 4.5,
          knockback: 0.65,
        });
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0xff6a1f, {
          y: 0.22,
          startScale: 0.4,
          endScale: 4.3,
          duration: 440,
          opacity: 0.95,
          thin: true,
        });
        this.spawnBurstColor(this.hero.position.x, this.hero.position.z, 0xff6a1f, 16);
        break;
      case 'aether_barrier':
        this.hero.userData.attack('skill3');
        this.busy = 600;
        this.shieldUntil = this.clock + rankScale * 1000;
        this.shieldReduction = 0.5;
        this.hp = Math.min(this.store.getMaxHp(), this.hp + 25);
        this.hintText = 'درع الأثير: حماية 50% وشفاء +25 صحة';
        this.vfx?.spawnAuraPillar(this.hero.position.x, this.hero.position.z, 0x43b9f5, {
          scale: 0.75,
          endScale: 1.45,
          duration: 560,
          opacity: 0.7,
        });
        this.vfx?.spawnSparks(this.hero.position.x, 0.8, this.hero.position.z, 0x45e696, 10, {
          orb: true,
          upBias: 0.0065,
          gravity: 0.000003,
        });
        this.vfx?.spawnFloatingTextAt(
          this.hero.position.x,
          2.6,
          this.hero.position.z,
          '+25 درع',
          '#45e696',
          1.1
        );
        break;

      // ── Necromancer ──
      case 'summon_skeleton':
        this.hero.userData.attack('cast');
        this.busy = 620;
        this.spawnSummon('skeleton', rankScale, 28000);
        this.hintText = 'استُدعي هيكل عظمي يقاتل إلى جانبك!';
        break;
      case 'bone_spear':
        this.hero.userData.attack('cast');
        this.busy = 540;
        this.spawnProjectile({
          kind: 'bone_spear',
          x: this.hero.position.x + Math.sin(this.facing) * 0.6,
          z: this.hero.position.z + Math.cos(this.facing) * 0.6,
          angle: this.facing,
          speed: 0.026,
          dmg: rankScale,
          pierce: true,
        });
        break;
      case 'life_drain':
        this.hero.userData.attack('cast');
        this.busy = 680;
        this.hits.push({ id: makeId('hit'),
          at: this.clock + 240,
          r: 4.2,
          arc: 4,
          n: rankScale,
          ahead: 0,
          healOnHit: true,
          vfxColor: 0x3ce0a3,
          vfxRing: 0x3ce0a3,
          vfxShake: 2.8,
        });
        this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, 0x3ce0a3, {
          y: 0.18,
          startScale: 0.5,
          endScale: 4.2,
          duration: 460,
          opacity: 0.85,
          thin: true,
        });
        this.spawnBurstColor(this.hero.position.x, this.hero.position.z, 0x3ce0a3, 12);
        break;
    }

    this.emitHud();
  }

  public triggerUltimate(): void {
    if (this.dead || this.indoors) return;
    if (this.ultCharge < 100) return;
    if (this.busy > 0 && this.casting === 'ultimate') return;

    this.ultCharge = 0;
    this.lastCombatAt = this.clock;
    playSfx('ult', this.store.state.settings?.soundEnabled ?? true);
    this.hero.userData.cancel();
    this.hits.length = 0;
    this.casting = 'ultimate';
    const near = this.nearestWolf(9);
    if (near) {
      this.facing = Math.atan2(
        near.m.position.x - this.hero.position.x,
        near.m.position.z - this.hero.position.z
      );
    }

    this.goal = null;
    this.job = null;
    this.marker.visible = false;

    const cls = this.store.getClassDef();
    const lvlDamage = (this.store.state.playerLevel - 1) * 3;
    const baseUlt = cls ? 92 + lvlDamage : 70 + lvlDamage;
    const ultColor = cls ? cls.accentColor : 0xff8a1f;

    this.vfx?.spawnShockwave(this.hero.position.x, this.hero.position.z, ultColor, {
      y: 0.2,
      startScale: 0.5,
      endScale: 3.4,
      duration: 500,
      opacity: 0.9,
      thin: true,
    });
    this.vfx?.spawnAuraPillar(this.hero.position.x, this.hero.position.z, ultColor, {
      scale: 0.75,
      endScale: 1.75,
      duration: 620,
      opacity: 0.72,
    });

    if (cls?.ultimateId === 'meteor') {
      this.hero.userData.attack('ultimate');
      this.busy = 1200;
      const tx = near ? near.m.position.x : this.hero.position.x + Math.sin(this.facing) * 4;
      const tz = near ? near.m.position.z : this.hero.position.z + Math.cos(this.facing) * 4;
      this.spawnSkyStrike({ tx, tz, delay: 900, radius: 4.8, dmg: baseUlt + 25, isMeteor: true });
    } else if (cls?.ultimateId === 'arrow_rain') {
      this.hero.userData.attack('shoot');
      this.busy = 750;
      const cx = near ? near.m.position.x : this.hero.position.x + Math.sin(this.facing) * 4.5;
      const cz = near ? near.m.position.z : this.hero.position.z + Math.cos(this.facing) * 4.5;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const r = i === 0 ? 0 : 1.9;
        this.spawnSkyStrike({
          tx: cx + Math.cos(a) * r,
          tz: cz + Math.sin(a) * r,
          delay: 400 + i * 160,
          radius: 2.2,
          dmg: Math.round(baseUlt * 0.42),
        });
      }
    } else {
      this.hero.userData.attack('ultimate');
      const knightUlt = cls?.id === 'knight';
      const assassinUlt = cls?.id === 'assassin';
      this.busy = knightUlt ? 1300 : assassinUlt ? 2200 : 2800;
      if (knightUlt) {
        this.shieldUntil = this.clock + 6000;
        this.shieldReduction = 0.6;
      } else if (cls?.id === 'berserker') {
        this.bloodRageUntil = this.clock + 10000;
      } else if (assassinUlt) {
        this.stealthUntil = this.clock + 5000;
      } else if (cls?.id === 'necromancer') {
        this.spawnSummon('skeleton', 18, 28000);
        this.spawnSummon('skeleton', 18, 28000);
      }

      this.hits.push({ id: makeId('hit'),
        at: this.clock + (knightUlt ? 620 : assassinUlt ? 1500 : 1540),
        r: cls ? 4.6 : 3.8,
        arc: 4,
        n: baseUlt,
        ahead: 1.2,
        healOnHit: cls?.id === 'necromancer',
        stunMs: cls?.id === 'knight' ? 2500 : undefined,
        vfxColor: ultColor,
        vfxRing: ultColor,
        vfxSlash: { color: ultColor, wide: true, tilt: 0.08, scale: 1.55 },
        vfxSpikes: ultColor,
        vfxShake: 6.5,
        knockback: 0.85,
      });
    }

    if (cls) {
      this.hintText = `المهارة النهائية: ${cls.ultimateName}!`;
      this.vfx?.spawnFloatingTextAt(
        this.hero.position.x,
        2.9,
        this.hero.position.z,
        `${cls.ultimateName}!`,
        '#ffd45e',
        1.25
      );
    }
    this.emitHud();
  }

  public refreshClassAccent(): void {
    const cls = this.store.getClassDef();
    if (this.hero) {
      this.hero.userData.setAccentColor(cls ? cls.accentColor : 0xff8a1f);
      this.hero.userData.setWeaponType(this.store.state.weaponType);
    }
  }

  public harvestOrPlantSoundBurst(plotPos: { x: number; z: number }, kind: 'herb' | 'water'): void {
    this.spawnBurstFn?.(plotPos, kind);
  }

  private nearestWolf(max: number): WolfEntity | undefined {
    return this.wolves
      .filter((o) => !o.dead)
      .map((o) => ({ o, d: o.m.position.distanceTo(this.hero.position) }))
      .filter((e) => e.d < max)
      .sort((a, b) => a.d - b.d)[0]?.o;
  }

  private edge(a: number): number {
    return edgeRadius(a);
  }

  private insideIsland(x: number, z: number, m: number): boolean {
    return insideIslandAt(x, z, m);
  }

  /** Check if position is within a building/indoor area boundary. */
  private insideBuilding(x: number, z: number, margin: number = 0): boolean {
    return insideBuildingAt(x, z, margin);
  }

  private isSand(x: number, z: number): boolean {
    return isSandAt(x, z);
  }

  private regionOf(x: number, z: number): RegionId {
    return regionAt(x, z);
  }

  /** Validate that a position is safe for indoor/outdoor transition. */
  private isTransitionSafe(x: number, z: number, toIn: boolean): boolean {
    // When entering building, check we're not already inside without reason
    if (toIn && this.indoors) return false;
    // When leaving building, check we're not trying to enter from invalid position
    if (!toIn && !this.indoors) return false;
    if (!toIn) {
      // Interior coordinates use ROOM (200, 200), while insideBuilding checks
      // the farmhouse's exterior footprint near FARM. Validate against the
      // interior doorway so the exit interaction can succeed from inside.
      const doorIn = { x: ROOM.x + 1, z: ROOM.z + 3.2 };
      return Math.hypot(x - doorIn.x, z - doorIn.z) <= 3;
    }
    // For entering, keep the existing farmhouse exterior boundary check.
    return this.insideBuilding(x, z, 3);
  }

  private travel(toIn: boolean): void {
    // Validate transition is safe
    if (!this.isTransitionSafe(this.hero.position.x, this.hero.position.z, toIn)) {
      this.emitHud();
      return;
    }

    const doorOut = { x: FARM.x - 4, z: FARM.z - 7 + 4.3 };
    const doorIn = { x: ROOM.x + 1, z: ROOM.z + 3.2 };
    this.indoors = toIn;
    const p = toIn ? doorIn : doorOut;
    this.hero.position.set(p.x, 0, p.z);
    this.facing = toIn ? Math.PI : 0;
    this.goal = null;
    this.job = null;
    this.marker.visible = false;
    this.snapCam = true;
    (this.scene.background as THREE.Color).setHex(toIn ? 0x17120f : 0x1d6f93);
    this.emitHud();
  }

  private emitHud(): void {
    const zone = zoneAt(this.hero.position.x, this.hero.position.z, this.indoors);
    const region: RegionId =
      zone === 'outside' ? regionAt(this.hero.position.x, this.hero.position.z) : zone;
    const counts = this.store.getQuestSummaryCounts();
    const maxRes = this.store.getMaxResource();
    this.onHudUpdate({
      save: this.store.state,
      hp: Math.ceil(Math.max(0, this.hp)),
      maxHp: this.store.getMaxHp(),
      resource: Math.min(maxRes, Math.floor(Math.max(0, this.resource))),
      maxResource: maxRes,
      resourceKind: this.store.getResourceKind(),
      ultCharge: Math.min(100, Math.floor(Math.max(0, this.ultCharge))),
      dead: this.dead > 0,
      hurtOpacity: Math.max(0, this.hurt / 350),
      indoors: this.indoors,
      region,
      hint: this.hintText,
      fastMode: this.fastMode,
      skillCooldowns: { ...this.skillCooldowns },
      warcryBuffMs: Math.max(
        0,
        Math.max(this.warcryUntil, this.bloodRageUntil) - this.clock
      ),
      shieldMs: Math.max(0, this.shieldUntil - this.clock),
      stealthMs: Math.max(0, this.stealthUntil - this.clock),
      summonCount: this.summons.length,
      crouching: this.crouching,
      autoMode: this.autoMode,
      interactPrompt:
        this.currentUsable && !this.dead && !this.currentModal
          ? this.currentUsable.label()
          : null,
      readyTurnInCount: counts.readyTurnInCount,
      availableQuestCount: counts.availableQuestCount,
    });
  }

  private initScene(): void {
    resetIdCounter();
    let seed = 11;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      this.onWebGLError('تعذّر تشغيل محرك 3D WebGL في هذا المتصفح.');
      return;
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);
    this.container.prepend(this.renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1d6f93);
    this.scene = scene;
    this.vfx = new CombatVfxManager(scene);

    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
    this.cam = cam;

    // Calibrated lighting for Three.js r155+ physical light intensities
    scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x6a5a40, 1.1));
    const sun = new THREE.DirectionalLight(0xffe0b0, 1.55);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.001;
    Object.assign(sun.shadow.camera, {
      left: -18,
      right: 18,
      top: 18,
      bottom: -18,
      far: 80,
    });
    scene.add(sun, sun.target);

    const PATHS = [
      [-27, 46, -27, -15],
      [-27, 6, 26, 6],
      [26, 6, 26, 28],
      [26, 6, 18, -17],
    ];
    const onPath = (x: number, z: number, w = 1.5) =>
      PATHS.some(([ax, az, bx, bz]) => {
        const dx = bx - ax;
        const dz = bz - az;
        const u = Math.max(
          0,
          Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))
        );
        return Math.hypot(x - ax - dx * u, z - az - dz * u) < w;
      });
    const inYard = (x: number, z: number, m = 0) =>
      Math.abs(x - FARM.x) < 15 + m && Math.abs(z - FARM.z) < 15 + m;

    const blob = (r: number, bump = 0.22) => {
      const g = new THREE.IcosahedronGeometry(r, 1).toNonIndexed();
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const y = p.getY(i);
        const z = p.getZ(i);
        const k = 1 + Math.sin(x * 7.1 + y * 13.3 + z * 5.7) * bump;
        p.setXYZ(i, x * k, y * k * 0.88, z * k);
      }
      return g;
    };
    const blade = (
      len: number,
      wide: number,
      rise: number,
      droop: number,
      yaw: number,
      n = 4,
      both = true
    ) => {
      const pt = (u: number, s: number): [number, number, number] => [
        len * u,
        rise * Math.sin(u * Math.PI * 0.75) - droop * u * u,
        s * wide * Math.sin(Math.PI * Math.min(0.92, u * 0.8 + 0.12)),
      ];
      const pos: number[] = [];
      const tri = (
        a: [number, number, number],
        b: [number, number, number],
        c: [number, number, number]
      ) => {
        pos.push(...a, ...b, ...c);
        if (both) pos.push(...a, ...c, ...b);
      };
      for (let i = 0; i < n; i++) {
        const a = i / n;
        const b = (i + 1) / n;
        tri(pt(a, -1), pt(b, -1), pt(b, 1));
        tri(pt(a, -1), pt(b, 1), pt(a, 1));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.rotateY(yaw);
      return g;
    };

    type MergePart = [
      THREE.BufferGeometry,
      number,
      number?,
      number?,
      number?,
      number?,
      number?,
    ];
    const merge = (parts: MergePart[]) => {
      const pos: number[] = [];
      const col: number[] = [];
      for (const [geo, color, x = 0, y = 0, z = 0, rx = 0, rz = 0] of parts) {
        const g = (geo.index ? geo.toNonIndexed() : geo.clone());
        g.applyMatrix4(
          new THREE.Matrix4()
            .makeRotationFromEuler(new THREE.Euler(rx, 0, rz))
            .setPosition(x, y, z)
        );
        const p = g.attributes.position;
        const c = new THREE.Color(color);
        for (let i = 0; i < p.count; i += 3) {
          const k = 0.9 + rand() * 0.2;
          for (let j = i; j < i + 3; j++) {
            pos.push(p.getX(j), p.getY(j), p.getZ(j));
            col.push(c.r * k, c.g * k, c.b * k);
          }
        }
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      out.computeVertexNormals();
      return out;
    };

    const lowMat = () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.95,
      });
    const cyl = (a: number, b: number, h: number, n = 6) =>
      new THREE.CylinderGeometry(a, b, h, n);
    const cone = (r: number, h: number, n = 7) => new THREE.ConeGeometry(r, h, n);
    const ico = (r: number) => new THREE.IcosahedronGeometry(r, 0);
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

    // Ground mesh
    const groundColor = (x: number, z: number) => {
      if (this.isSand(x, z)) return this.regionOf(x, z) === 'volcano' ? 0x8a7a68 : 0xe4cf94;
      if (onPath(x, z)) return 0xb8945f;
      const r = this.regionOf(x, z);
      if (r === 'volcano')
        return Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < 17
          ? 0x463c3a
          : rand() > 0.5
          ? 0x655a52
          : 0x5d524b;
      if (r === 'plains') return rand() > 0.5 ? 0xa9bd4e : 0x9fb347;
      if (r === 'farm') return inYard(x, z) ? 0x86b350 : 0x74a847;
      return rand() > 0.5 ? 0x6fae45 : 0x66a33f;
    };
    {
      const N = 220;
      const rings = [0];
      const pos: number[] = [];
      const col: number[] = [];
      for (let i = 1; i <= 42; i++) rings.push(i / 42);
      rings.push(1.06);
      const point = (r: number, i: number): [number, number, number] => {
        const a = (i / N) * Math.PI * 2;
        const d = this.edge(a) * r;
        return [
          Math.cos(a) * d,
          r > 1 ? -1.4 : r === 1 ? -0.15 : 0,
          Math.sin(a) * d,
        ];
      };
      const tri = (
        a: [number, number, number],
        b: [number, number, number],
        c: [number, number, number]
      ) => {
        const x = (a[0] + b[0] + c[0]) / 3;
        const z = (a[2] + b[2] + c[2]) / 3;
        const color = new THREE.Color(
          Math.min(a[1], b[1], c[1]) < -1 ? 0xbfa877 : groundColor(x, z)
        ).multiplyScalar(0.95 + rand() * 0.08);
        for (const p of [a, b, c]) {
          pos.push(...p);
          col.push(color.r, color.g, color.b);
        }
      };
      for (let k = 0; k < rings.length - 1; k++) {
        for (let i = 0; i < N; i++) {
          const a = point(rings[k], i);
          const b = point(rings[k], i + 1);
          const c = point(rings[k + 1], i + 1);
          const d = point(rings[k + 1], i);
          tri(a, c, d);
          if (k) tri(a, b, c);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      const mat = lowMat();
      mat.side = THREE.DoubleSide;
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      scene.add(m);
    }

    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240, 56, 56),
      new THREE.MeshStandardMaterial({
        color: 0x2c9ec0,
        transparent: true,
        opacity: 0.82,
        flatShading: true,
        roughness: 0.35,
      })
    );
    water.geometry.rotateX(-Math.PI / 2);
    water.position.y = -0.45;
    scene.add(water);

    const add = (
      geo: THREE.BufferGeometry,
      x: number,
      z: number,
      o: { mat?: THREE.Material; y?: number; ry?: number; s?: number } = {}
    ) => {
      const m = new THREE.Mesh(geo, o.mat || lowMat());
      m.position.set(x, o.y || 0, z);
      m.rotation.y = o.ry || 0;
      m.scale.setScalar(o.s || 1);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      return m;
    };
    const block = (x: number, z: number, r: number) =>
      this.solids.push({ id: makeId('solid'), x, z, r });
    const free = (x: number, z: number) => !this.isSand(x, z) && !onPath(x, z, 2);

    const place = (
      minGap: number,
      margin: number,
      test: (x: number, z: number) => boolean
    ) => {
      for (let n = 0; n < 400; n++) {
        const x = (rand() - 0.5) * 122;
        const z = (rand() - 0.5) * 122;
        if (
          this.insideIsland(x, z, margin) &&
          test(x, z) &&
          this.solids.every((s) => Math.hypot(s.x - x, s.z - z) > minGap)
        ) {
          return { x, z };
        }
      }
      return null;
    };

    // Trees
    const leafyTree = (dark: number, mid: number, light: number) => {
      const parts: MergePart[] = [
        [cyl(0.2, 0.34, 2.3, 8), 0x7a5232, 0, 1.15],
        [cyl(0.08, 0.14, 1.2, 6), 0x6b4529, 0.45, 2.1, 0, 0, -0.8],
        [cyl(0.07, 0.12, 1, 6), 0x6b4529, -0.38, 2, 0.15, 0.25, 0.85],
      ];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        parts.push([
          cone(0.13, 0.7, 5),
          0x6b4529,
          Math.cos(a) * 0.34,
          0.16,
          Math.sin(a) * 0.34,
          Math.sin(a) * 1.25,
          -Math.cos(a) * 1.25,
        ]);
      }
      parts.push(
        [blob(1.15), mid, 0, 2.95, 0],
        [blob(0.82), dark, 0.95, 2.55, 0.25],
        [blob(0.8), dark, -0.9, 2.6, -0.2],
        [blob(0.75), dark, 0.1, 2.5, -0.9],
        [blob(0.72), mid, -0.15, 2.55, 0.92],
        [blob(0.78), light, 0.45, 3.55, 0.3],
        [blob(0.72), mid, -0.55, 3.45, -0.25],
        [blob(0.62), light, 0, 4.05, 0]
      );
      for (let i = 0; i < 34; i++) {
        const a = i * 2.4;
        const h = 2.4 + (i % 9) * 0.2;
        const r = 1.45 - Math.abs(h - 3) * 0.45;
        parts.push([
          blade(0.42, 0.14, 0.08, 0.12, a),
          i % 3 ? light : mid,
          Math.cos(a) * r,
          h,
          -Math.sin(a) * r,
        ]);
      }
      return merge(parts);
    };
    const leafy = leafyTree(0x2f7a35, 0x449a3c, 0x66b84a);
    const oak = leafyTree(0x4c7a2a, 0x6f9c33, 0x9bbf45);
    const pine = (() => {
      const parts: MergePart[] = [[cyl(0.17, 0.32, 2, 8), 0x6b4529, 0, 1]];
      [
        [1.5, 1.15],
        [1.32, 1.8],
        [1.12, 2.45],
        [0.9, 3.05],
        [0.68, 3.6],
        [0.44, 4.1],
      ].forEach(([r, y], i) => {
        parts.push([
          cone(r * 0.86, 0.95, 10),
          i % 2 ? 0x2d7745 : 0x24663c,
          0,
          y + 0.15,
        ]);
        const n = 11;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2 + i * 0.5;
          parts.push([
            blade(r * 0.75, 0.17, 0.05, 0.36, a),
            k % 2 ? 0x38894c : 0x2b7040,
            Math.cos(a) * r * 0.52,
            y,
            -Math.sin(a) * r * 0.52,
          ]);
        }
      });
      parts.push([cone(0.2, 0.8, 7), 0x45985a, 0, 4.65]);
      return merge(parts);
    })();
    const burnt = merge([
      [cyl(0.16, 0.36, 1.6, 7), 0x2a2320, 0, 0.8],
      [cyl(0.11, 0.17, 1.5, 7), 0x231e1c, 0.1, 2.2, 0, 0, -0.14],
      [cyl(0.02, 0.1, 0.9, 6), 0x1c1817, 0.12, 3.3, 0.05, 0.1, 0.1],
      [cyl(0.05, 0.12, 1.4), 0x211c1a, 0.55, 2.2, 0, 0, -0.9],
      [cyl(0.02, 0.06, 0.7), 0x191615, 1.15, 2.85, 0, 0, -0.35],
      [cyl(0.04, 0.1, 1.1), 0x2f2724, -0.4, 1.9, 0.1, 0, 0.95],
      [cyl(0.015, 0.05, 0.6), 0x1c1817, -0.85, 2.4, 0.2, 0.2, 0.3],
      [cyl(0.03, 0.08, 0.9), 0x1c1817, 0.05, 2.9, -0.3, -0.7, 0],
      [cone(0.14, 0.7, 5), 0x2a2320, 0.35, 0.15, 0, 0, -1.3],
      [cone(0.14, 0.7, 5), 0x2a2320, -0.25, 0.15, 0.28, 1.3, 0.9],
      [ico(0.07), 0xff7a1f, 0.17, 1.1, 0.2],
      [ico(0.05), 0xff9a2f, -0.05, 2.1, 0.17],
    ]);
    const palm = (() => {
      const parts: MergePart[] = [];
      const bend = (u: number) => u * u * 0.7;
      for (let i = 0; i < 9; i++) {
        const u = i / 9;
        parts.push([
          cyl(0.15 - u * 0.05, 0.22 - u * 0.07, 0.5, 8),
          i % 2 ? 0x9a7043 : 0x84603a,
          bend(u),
          0.24 + i * 0.46,
          0,
          0,
          -u * 0.32,
        ]);
      }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        parts.push([
          blade(2.3, 0.42, 0.75, 1.15, a),
          i % 2 ? 0x3f9a3f : 0x56ad45,
          0.7,
          4.2,
          0,
        ]);
      }
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26;
        parts.push([blade(1.3, 0.25, 0.8, 0.3, a), 0x6cbc4e, 0.7, 4.25, 0]);
      }
      for (const [x, z] of [
        [0.9, 0.1],
        [0.55, 0.2],
        [0.65, -0.2],
      ]) {
        parts.push([blob(0.2, 0.05), 0x6d4a2a, x, 4.02, z]);
      }
      return merge(parts);
    })();
    const cedar = (() => {
      const parts: MergePart[] = [
        [cyl(0.18, 0.42, 3.3, 8), 0x6b4a2f, 0, 1.65],
        [cyl(0.26, 0.34, 0.5, 8), 0x5b3d27, 0, 0.25],
      ];
      const layers: [number, number][] = [
        [1.7, 2.15],
        [1.45, 2.8],
        [1.12, 3.4],
        [0.78, 3.95],
      ];
      layers.forEach(([r, y], i) => {
        parts.push([cone(r, 1.05, 11), i % 2 ? 0x2f6b52 : 0x397a5e, 0, y]);
        const n = 9;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2 + i * 0.6;
          parts.push([
            blade(r * 0.95, 0.2, 0.28, 0.62, a),
            k % 2 ? 0x3d8566 : 0x34755a,
            0,
            y - 0.1,
          ]);
        }
      });
      parts.push([cone(0.34, 1, 8), 0x50987a, 0, 4.5]);
      parts.push([ico(0.12), 0x7fc4a0, 0, 5]);
      return merge(parts);
    })();
    const avallon = (() => {
      const parts: MergePart[] = [
        [cyl(0.2, 0.46, 2.9, 8), 0xcfb887, 0, 1.45],
        [cyl(0.34, 0.5, 0.5, 8), 0xb89a6a, 0, 0.25],
      ];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        parts.push([
          blob(0.18, 0.1),
          0xc4a878,
          Math.cos(a) * 0.32,
          0.14,
          Math.sin(a) * 0.32,
        ]);
      }
      parts.push(
        [blob(1.35), 0xffe9a6, 0, 3.55, 0],
        [blob(0.9), 0xffd45e, 0.95, 3.15, 0.3],
        [blob(0.86), 0xffd45e, -0.9, 3.2, -0.25],
        [blob(0.8), 0xfff3c8, 0.1, 3.1, -0.95],
        [blob(0.78), 0x9fe8ff, -0.15, 3.15, 0.95],
        [blob(0.72), 0xfffbe0, 0.4, 4.2, 0.3],
        [blob(0.66), 0xffe9a6, -0.5, 4.15, -0.2],
        [blob(0.5), 0xffffff, 0, 4.75, 0]
      );
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.3;
        parts.push([
          blade(1.7, 0.24, 1.15, 0.3, a),
          i % 3 ? 0xffe9a6 : 0x9fe8ff,
          0,
          3.4 + (i % 4) * 0.18,
        ]);
      }
      for (let i = 0; i < 12; i++) {
        const a = i * 2.399;
        const r = 1.4 + (i % 4) * 0.22;
        parts.push([
          ico(0.1 + (i % 3) * 0.03),
          i % 2 ? 0xfff3c8 : 0x8fdcff,
          Math.cos(a) * r,
          3.5 + (i % 5) * 0.38,
          Math.sin(a) * r,
        ]);
      }
      return merge(parts);
    })();
    const stumpGeo = merge([
      [cyl(0.3, 0.38, 0.4), 0x7a5232, 0, 0.2],
      [cyl(0.27, 0.27, 0.04), 0xd2a76b, 0, 0.42],
    ]);
    const treeGeo: Record<TreeTypeId, THREE.BufferGeometry> = {
      leafy,
      oak,
      pine,
      palm,
      cedar,
      burnt,
      avallon,
    };

    const addTree = (
      geo: THREE.BufferGeometry,
      p: { x: number; z: number } | null,
      type: TreeTypeId
    ) => {
      if (!p) return;
      const maxTier = ISLAND_MAX_RESOURCE_TIER[this.islandIndex] ?? 2;
      if (TREE_TYPES[type].tier > maxTier) return;
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      g.rotation.y = rand() * 6;
      g.scale.setScalar(0.72 + rand() * 0.3);
      const mat = lowMat();
      mat.transparent = true;
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      g.add(m);
      const stump = new THREE.Mesh(stumpGeo, lowMat());
      stump.visible = false;
      stump.castShadow = true;
      g.add(stump);
      scene.add(g);
      const t: TreeObj = {
        id: makeId('tree'),
        type,
        x: p.x,
        z: p.z,
        r: 0.45,
        g,
        m,
        stump,
        hp: TREE_TYPES[type].hp,
        down: 0,
        shake: 0,
      };
      m.userData.tree = t;
      this.trees.push(t);
      this.solids.push(t);
    };

    const addRock = (
      geo: THREE.BufferGeometry,
      p: { x: number; z: number },
      s: number,
      res: 'ore' | 'stone'
    ) => {
      const m = add(geo, p.x, p.z, { s, ry: rand() * 6 });
      const n: NodeObj = {
        id: makeId('node'),
        kind: 'ore',
        res,
        x: p.x,
        z: p.z,
        r: 0.8 * s,
        m,
        hp: 4,
        down: 0,
        shake: 0,
        s,
      };
      m.userData.node = n;
      this.nodes.push(n);
      this.solids.push(n);
    };

    // Volcano
    const mountain = (() => {
      const prof = [
        [14, 0],
        [11, 2.2],
        [8, 5],
        [6, 8],
        [4.4, 10.5],
        [3.3, 11.3],
        [2.4, 10.2],
      ];
      const N = 22;
      const R = prof.map(([r, y], k) =>
        Array.from({ length: N }, (_, i) => {
          const a = (i / N) * Math.PI * 2;
          const j = 1 + (k && k < 6 ? (rand() - 0.5) * 0.2 : 0);
          return [
            Math.cos(a) * r * j,
            y + (k && k < 6 ? (rand() - 0.5) * 0.6 : 0),
            Math.sin(a) * r * j,
          ];
        })
      );
      const pos: number[] = [];
      const col: number[] = [];
      const lava: number[] = [];
      for (let k = 0; k < R.length - 1; k++) {
        for (let i = 0; i < N; i++) {
          const n = (i + 1) % N;
          const a = R[k][i];
          const b = R[k][n];
          const c = R[k + 1][n];
          const d = R[k + 1][i];
          for (const t of [
            [a, c, b],
            [a, d, c],
          ]) {
            const color = new THREE.Color(
              k > 3 ? 0x2e2523 : k % 2 ? 0x55443e : 0x4a3c38
            ).multiplyScalar(0.9 + rand() * 0.2);
            for (const p of t) {
              pos.push(...p);
              col.push(color.r, color.g, color.b);
            }
          }
        }
      }
      for (const i of [2, 7, 13, 18]) {
        for (let k = 1; k < 5; k++) {
          const lift = (p: number[]) => [p[0] * 1.025, p[1] + 0.08, p[2] * 1.025];
          const a = lift(R[k][i]);
          const b = lift(R[k + 1][i]);
          const c = lift(R[k][(i + 1) % N]);
          const m = a.map((v, j) => v + (c[j] - v) * 0.4);
          const n = b.map(
            (v, j) => v + (lift(R[k + 1][(i + 1) % N])[j] - v) * 0.4
          );
          lava.push(...a, ...n, ...m, ...a, ...b, ...n);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      const group = new THREE.Group();
      group.position.set(VOLCANO.x, 0, VOLCANO.z);
      scene.add(group);
      const mat = lowMat();
      mat.transparent = true;
      mat.side = THREE.DoubleSide;
      const body = new THREE.Mesh(g, mat);
      body.castShadow = true;
      group.add(body);
      const hot = new THREE.MeshBasicMaterial({
        color: 0xff6a14,
        side: THREE.DoubleSide,
        transparent: true,
      });
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lava, 3));
      group.add(new THREE.Mesh(lg, hot));
      const top = new THREE.Mesh(new THREE.CircleGeometry(2.9, 18), hot);
      top.rotation.x = -Math.PI / 2;
      top.position.y = 10.5;
      group.add(top);
      const glow = new THREE.PointLight(0xff5a14, 2.2, 24);
      glow.position.y = 13;
      group.add(glow);
      const smoke = Array.from({ length: 9 }, () => {
        const m = new THREE.Mesh(
          ico(1),
          new THREE.MeshBasicMaterial({
            color: 0x6b6466,
            transparent: true,
            depthWrite: false,
          })
        );
        group.add(m);
        return m;
      });
      block(VOLCANO.x, VOLCANO.z, 13.4);
      return { mat, hot, smoke };
    })();

    const poolsMat = new THREE.MeshBasicMaterial({ color: 0xff6a14 });
    for (let i = 0; i < 9; i++) {
      const p = place(
        3.5,
        5,
        (x, z) => this.regionOf(x, z) === 'volcano' && free(x, z)
      );
      if (!p) continue;
      const r = 0.8 + rand() * 1.1;
      const rim = add(new THREE.CircleGeometry(r * 1.3, 9), p.x, p.z, {
        y: 0.02,
        mat: new THREE.MeshStandardMaterial({ color: 0x231c1b }),
      });
      rim.rotation.x = -Math.PI / 2;
      const hot = add(new THREE.CircleGeometry(r, 9), p.x, p.z, {
        y: 0.04,
        mat: poolsMat,
      });
      hot.rotation.x = -Math.PI / 2;
      hot.castShadow = false;
      this.lavaPools.push({ id: makeId('lava'), x: p.x, z: p.z, r });
      block(p.x, p.z, r);
    }

    const ores = [0xd9843b, 0x62d6e8, 0xe8c84a, 0xb06be0].map((c) =>
      merge([
        [new THREE.DodecahedronGeometry(0.8, 0), 0x4f4a4c, 0, 0.35],
        [new THREE.DodecahedronGeometry(0.45, 0), 0x423e40, 0.65, 0.2, 0.3],
        [cone(0.22, 0.8, 4), c, -0.2, 1.05, 0.1, 0, 0.4],
        [cone(0.17, 0.6, 4), c, 0.28, 0.95, -0.2, -0.4, -0.3],
        [ico(0.18), c, 0.3, 0.45, 0.62],
      ])
    );
    for (let i = 0; i < 46; i++) {
      const p = place(
        2.3,
        3,
        (x, z) => this.regionOf(x, z) === 'volcano' && free(x, z)
      );
      if (!p) continue;
      addRock(ores[i % 4], p, 0.7 + rand() * 0.6, 'ore');
    }
    // Charred trees are tier 4, so they only spawn on the second island.
    for (let i = 0; i < 45; i++) {
      addTree(
        burnt,
        place(2.6, 4, (x, z) => this.regionOf(x, z) === 'volcano' && free(x, z)),
        'burnt'
      );
    }

    // Farm & House
    const wallMat = lowMat();
    wallMat.transparent = true;
    const house = (() => {
      const parts: MergePart[] = [];
      for (let i = 0; i < 7; i++) {
        const y = 0.28 + i * 0.46;
        for (const z of [-3, 3]) {
          parts.push([
            cyl(0.25, 0.25, 8.5, 7),
            i % 2 ? 0x8a5a34 : 0x7a4e2e,
            0,
            y,
            z,
            0,
            Math.PI / 2,
          ]);
        }
        for (const x of [-4, 4]) {
          parts.push([
            cyl(0.25, 0.25, 6.5, 7),
            i % 2 ? 0x7a4e2e : 0x8a5a34,
            x,
            y + 0.2,
            0,
            Math.PI / 2,
            0,
          ]);
        }
      }
      for (const s of [-1, 1]) {
        parts.push([box(9.2, 0.25, 4.5), 0xa63f32, 0, 4.4, s * 1.75, s * 0.62, 0]);
        parts.push([box(9.3, 0.3, 0.3), 0x7d2d25, 0, 3.2, s * 3.58]);
      }
      parts.push([box(9.3, 0.35, 0.4), 0x7d2d25, 0, 5.68, 0]);
      for (const x of [-4, 4]) {
        for (const [w, y] of [
          [5, 3.65],
          [3.4, 4.3],
          [1.7, 4.95],
        ]) {
          parts.push([box(0.3, 0.68, w), 0x9a6a40, x, y, 0]);
        }
      }
      parts.push(
        [box(1.4, 2.4, 0.2), 0x4a2e1c, 0, 1.2, 3.25],
        [ico(0.1), 0xe8c84a, 0.45, 1.15, 3.4]
      );
      for (const x of [-2.4, 2.4]) {
        parts.push(
          [box(1.3, 1.1, 0.2), 0x5a3b27, x, 1.8, 3.25],
          [box(1, 0.8, 0.24), 0xffd98a, x, 1.8, 3.27],
          [box(0.1, 0.8, 0.28), 0x5a3b27, x, 1.8, 3.28]
        );
      }
      parts.push(
        [box(0.9, 2.6, 0.9), 0x8d8a86, 2.6, 5.3, -1.4],
        [box(2.4, 0.25, 1), 0x9a9690, 0, 0.12, 3.8]
      );
      const pos = { x: FARM.x - 4, z: FARM.z - 7, mesh: null as unknown as THREE.Mesh };
      pos.mesh = add(merge(parts), pos.x, pos.z, { mat: wallMat });
      for (let x = -4; x <= 4; x += 1.33) {
        for (let z = -2.7; z <= 2.7; z += 1.35) {
          block(pos.x + x, pos.z + z, 0.75);
        }
      }
      return pos;
    })();

    const post = merge([
      [cyl(0.14, 0.17, 1.3), 0x8a6038, 0, 0.65],
      [cone(0.17, 0.25, 6), 0x6d4a2c, 0, 1.42],
    ]);
    const rails = merge([
      [box(1.7, 0.13, 0.09), 0xa57a4a, 0, 0.55],
      [box(1.7, 0.13, 0.09), 0xa57a4a, 0, 1.02],
    ]);
    for (let side = 0; side < 4; side++) {
      for (let u = -15; u < 15; u += 1.5) {
        const mid = u + 0.75;
        const at = (v: number): [number, number] =>
          [
            [v, 15],
            [15, -v],
            [-v, -15],
            [-15, v],
          ][side] as [number, number];
        const gate = side === 0 && Math.abs(mid - 1) < 2.6;
        const [px, pz] = at(u);
        if (!(side === 0 && Math.abs(u - 1) < 2.2)) {
          add(post, FARM.x + px, FARM.z + pz);
        }
        if (gate) continue;
        const [mx, mz] = at(mid);
        add(rails, FARM.x + mx, FARM.z + mz, { ry: side % 2 ? Math.PI / 2 : 0 });
        for (const d of [-0.5, 0, 0.5]) {
          const [bx, bz] = at(mid + d);
          block(FARM.x + bx, FARM.z + bz, 0.3);
        }
      }
    }

    // Farm gate
    {
      const gx = FARM.x + 1;
      const gz = FARM.z + 15;
      add(
        merge([
          [cyl(0.28, 0.34, 3.4), 0x6d4a2c, -2.4, 1.7],
          [cyl(0.28, 0.34, 3.4), 0x6d4a2c, 2.4, 1.7],
          [box(5.8, 0.4, 0.45), 0x8a5a34, 0, 3.4],
          [box(2.2, 0.7, 0.2), 0xc9a066, 0, 2.9],
          [cone(0.4, 0.5, 4), 0x7d2d25, -2.4, 3.9],
          [cone(0.4, 0.5, 4), 0x7d2d25, 2.4, 3.9],
        ]),
        gx,
        gz
      );
      const leaf: MergePart[] = [];
      for (let i = 0; i < 5; i++) {
        leaf.push([box(0.18, 1.5, 0.09), 0xa57a4a, 0.2 + i * 0.42, 0.85]);
      }
      leaf.push(
        [box(2, 0.14, 0.12), 0x8a6038, 1.05, 0.5],
        [box(2, 0.14, 0.12), 0x8a6038, 1.05, 1.25]
      );
      const openGate = merge(leaf);
      add(openGate, gx - 2.2, gz, { ry: 1.9 });
      add(openGate, gx + 2.2, gz, { ry: 1.25 });
      block(gx - 2.4, gz, 0.4);
      block(gx + 2.4, gz, 0.4);
    }

    // Hay bales
    {
      const hay = merge([
        [cyl(0.8, 0.8, 1.2, 10), 0xdcb54e, 0, 0.8, 0, 0, Math.PI / 2],
        [cyl(0.81, 0.81, 0.12, 10), 0xa57a2e, 0, 0.8, 0, 0, Math.PI / 2],
      ]);
      for (const [x, z] of [
        [9, -9],
        [10.5, -7.5],
        [11, 5],
      ]) {
        add(hay, FARM.x + x, FARM.z + z, { ry: rand() * 3 });
        block(FARM.x + x, FARM.z + z, 0.9);
      }
    }

    const FOREST_MIX: TreeTypeId[] = ['leafy', 'pine', 'oak', 'leafy', 'pine'];
    // Perimeter & forest trees
    for (let side = 0; side < 4; side++) {
      for (let u = -17; u <= 17; u += 3.1) {
        const [x, z] = [
          [u, 18],
          [18, -u],
          [-u, -18],
          [-18, u],
        ][side];
        const p = {
          x: FARM.x + x + (rand() - 0.5),
          z: FARM.z + z + (rand() - 0.5),
        };
        if (this.insideIsland(p.x, p.z, 5.8) && !onPath(p.x, p.z, 3.5)) {
          const type: TreeTypeId = rand() > 0.4 ? 'pine' : 'leafy';
          addTree(treeGeo[type], p, type);
        }
      }
    }
    for (let i = 0; i < 22; i++) {
      addTree(
        leafy,
        place(
          3,
          6,
          (x, z) =>
            this.regionOf(x, z) === 'farm' && !inYard(x, z, 4) && free(x, z)
        ),
        'leafy'
      );
    }
    for (let i = 0; i < 110; i++) {
      const type = FOREST_MIX[i % FOREST_MIX.length];
      addTree(
        treeGeo[type],
        place(
          3.1,
          6,
          (x, z) =>
            this.regionOf(x, z) === 'forest' &&
            free(x, z) &&
            Math.hypot(x - BEACH.x, z - BEACH.z) > 7
        ),
        type
      );
    }
    for (let i = 0; i < 30; i++) {
      addTree(
        palm,
        place(
          3,
          1.5,
          (x, z) =>
            this.isSand(x, z) &&
            this.regionOf(x, z) !== 'volcano' &&
            !onPath(x, z) &&
            Math.hypot(x - BEACH.x, z - BEACH.z) > 5
        ),
        'palm'
      );
    }
    // Cedar (tier 3) and Avallon (tier 5) only spawn on the second island.
    for (let i = 0; i < 26; i++) {
      addTree(
        cedar,
        place(
          3.1,
          6,
          (x, z) =>
            this.regionOf(x, z) === 'forest' &&
            free(x, z) &&
            Math.hypot(x - BEACH.x, z - BEACH.z) > 10
        ),
        'cedar'
      );
    }
    for (let i = 0; i < 6; i++) {
      addTree(
        cedar,
        place(6, 6, (x, z) => this.regionOf(x, z) === 'plains' && free(x, z)),
        'cedar'
      );
    }
    for (let i = 0; i < 5; i++) {
      addTree(
        avallon,
        place(
          4.5,
          8,
          (x, z) =>
            this.regionOf(x, z) === 'forest' &&
            free(x, z) &&
            Math.hypot(x - BEACH.x, z - BEACH.z) > 14
        ),
        'avallon'
      );
    }
    for (let i = 0; i < 10; i++) {
      addTree(
        leafy,
        place(6, 6, (x, z) => this.regionOf(x, z) === 'plains' && free(x, z)),
        'leafy'
      );
    }

    // Rocks & swaying grass/flowers
    const rockGeo = merge([
      [new THREE.DodecahedronGeometry(0.8, 0), 0x8d9298, 0, 0.35],
      [new THREE.DodecahedronGeometry(0.45, 0), 0x767b82, 0.65, 0.2, 0.3],
    ]);
    for (let i = 0; i < 55; i++) {
      const p = place(2.2, 2, (x, z) => {
        const r = this.regionOf(x, z);
        return (
          (r === 'forest' || r === 'plains') &&
          !onPath(x, z, 2) &&
          Math.hypot(x - BEACH.x, z - BEACH.z) > 5
        );
      });
      if (!p) continue;
      addRock(rockGeo, p, 0.6 + rand() * 0.7, 'stone');
    }

    const wind = { value: 0 };
    const swayMat = () => {
      const m = lowMat();
      m.side = THREE.DoubleSide;
      m.onBeforeCompile = (sh) => {
        sh.uniforms.wind = wind;
        sh.vertexShader =
          'uniform float wind;\n' +
          sh.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat k=sin(wind+instanceMatrix[3].x*.7+instanceMatrix[3].z*.5)*position.y*.16;transformed.x+=k;transformed.z+=k*.6;\n#endif'
          );
      };
      return m;
    };
    const scatter = (
      geo: THREE.BufferGeometry,
      count: number,
      test: (x: number, z: number) => boolean,
      still = false,
      runtimePlacementType = 'unclassified'
    ) => {
      const cells = new Map<string, THREE.Matrix4[]>();
      const d = new THREE.Object3D();
      const mat = still ? lowMat() : swayMat();
      let n = 0;
      for (let i = 0; i < count * 12 && n < count; i++) {
        const x = (rand() - 0.5) * 122;
        const z = (rand() - 0.5) * 122;
        if (!this.insideIsland(x, z, 1) || !test(x, z)) continue;
        d.position.set(x, 0, z);
        d.rotation.y = rand() * 6;
        d.scale.setScalar(0.6 + rand() * 0.8);
        d.updateMatrix();
        const key = `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key)!.push(d.matrix.clone());
        n++;
      }
      for (const [key, list] of cells) {
        const [i, j] = key.split(',').map(Number);
        const g = geo.clone();
        g.boundingSphere = new THREE.Sphere(
          new THREE.Vector3(i * 20 + 10, 0, j * 20 + 10),
          16
        );
        const mesh = new THREE.InstancedMesh(g, mat, list.length);
        list.forEach((m, k) => mesh.setMatrixAt(k, m));
        if (import.meta.env.DEV) {
          registerRuntimePlacement(mesh, {
            id: `scatter:${runtimePlacementType}:${key}`,
            type: runtimePlacementType,
          });
        }
        mesh.receiveShadow = true;
        scene.add(mesh);
      }
    };

    const tuft = (
      n: number,
      len: number,
      wide: number,
      rise: number,
      droop: number,
      colors: number[]
    ) =>
      merge(
        Array.from({ length: n }, (_, i) => [
          blade(len * (0.7 + (i % 3) * 0.2), wide, rise * (0.75 + (i % 2) * 0.35), droop, i * 2.4, 2, false),
          colors[i % colors.length],
          0,
          0,
          0,
        ])
      );
    const flower = (c: number) => {
      const parts: MergePart[] = [
        [cyl(0.015, 0.02, 0.34, 4), 0x4d8a33, 0, 0.17],
        [blade(0.2, 0.06, 0.1, 0.06, 0.5), 0x5fa23d, 0, 0.05],
        [blade(0.18, 0.05, 0.09, 0.06, 3.6), 0x5fa23d, 0, 0.08],
        [ico(0.045), 0xf6c93b, 0, 0.37],
      ];
      for (let i = 0; i < 6; i++) {
        parts.push([
          blade(0.15, 0.055, 0.04, 0.02, (i / 6) * Math.PI * 2),
          c,
          0,
          0.35,
        ]);
      }
      return merge(parts);
    };
    const grassy = (x: number, z: number) => {
      const r = this.regionOf(x, z);
      return free(x, z) && (r === 'forest' || (r === 'farm' && !inYard(x, z)));
    };
    const plain = (x: number, z: number) =>
      this.regionOf(x, z) === 'plains' && free(x, z);
    const woods = (x: number, z: number) =>
      this.regionOf(x, z) === 'forest' && free(x, z);

    scatter(tuft(7, 0.36, 0.035, 0.55, 0.1, [0x7fc24e, 0x5f9e3c, 0x8fcf58]), 1900, grassy, false, 'grass-short');
    scatter(tuft(9, 0.5, 0.035, 1.05, 0.25, [0xf4ee8a, 0xd8e66c, 0xfff59a, 0xc4da62]), 1700, plain, false, 'grass-plains');
    scatter(tuft(9, 0.75, 0.13, 0.6, 0.45, [0x3f8f3a, 0x55a845, 0x2f7a35]), 330, woods, false, 'grass-forest');
    scatter(
      merge([
        [blob(0.45), 0x3f8636, 0, 0.3],
        [blob(0.32), 0x58a343, 0.36, 0.22, 0.12],
        [blob(0.3), 0x347530, -0.32, 0.2, -0.12],
        [ico(0.06), 0xd9433a, 0.18, 0.6, 0.2],
        [ico(0.06), 0xd9433a, -0.2, 0.45, 0.18],
        [ico(0.06), 0xd9433a, 0.45, 0.4, -0.05],
      ]),
      170,
      (x, z) => woods(x, z) || (plain(x, z) && rand() < 0.3),
      true,
      'berry-bush'
    );
    scatter(
      merge([
        [cyl(0.05, 0.07, 0.22, 6), 0xf0e6d2, 0, 0.11],
        [cone(0.18, 0.16, 8), 0xc8402f, 0, 0.28],
        [cyl(0.035, 0.045, 0.13, 6), 0xf0e6d2, 0.2, 0.065, 0.08],
        [cone(0.11, 0.1, 7), 0xd9573a, 0.2, 0.17, 0.08],
        [ico(0.025), 0xfff4e0, 0.06, 0.32, 0.07],
      ]),
      120,
      woods,
      true,
      'forest-flower'
    );
    for (const [c, n] of [
      [0xf2e36b, 240],
      [0xe8705f, 170],
      [0xa98be8, 160],
    ]) {
      scatter(
        flower(c),
        n,
        (x, z) => plain(x, z) || (c !== 0xa98be8 && grassy(x, z) && rand() < 0.25),
        false,
        `flower-${c.toString(16)}`
      );
    }
    scatter(
      merge([[ico(0.12), 0x2b2626, 0, 0.04]]),
      260,
      (x, z) => this.regionOf(x, z) === 'volcano' && free(x, z),
      true,
      'volcanic-rubble'
    );
    scatter(merge([[ico(0.1), 0xf3ead7, 0, 0.04]]), 220, (x, z) => this.isSand(x, z), true, 'beach-pebbles');

    // Healing herbs
    const herbParts: MergePart[] = [];
    for (let i = 0; i < 8; i++) {
      herbParts.push([
        blade(0.62, 0.17, 0.42, 0.2, (i / 8) * Math.PI * 2),
        i % 2 ? 0x2fd08a : 0x1fae78,
        0,
        0.02,
      ]);
    }
    for (const [x, y, z] of [
      [0, 0.72, 0],
      [0.17, 0.55, 0.1],
      [-0.15, 0.58, -0.08],
      [0.02, 0.5, -0.19],
    ]) {
      herbParts.push(
        [cyl(0.015, 0.02, y, 4), 0x2a8a5a, x * 0.6, y / 2, z * 0.6],
        [ico(0.09), 0xfff6a8, x, y, z]
      );
    }
    const herbGeo = merge(herbParts);
    for (let i = 0; i < 80; i++) {
      const p = place(
        1.6,
        4,
        (x, z) => free(x, z) && this.regionOf(x, z) !== 'volcano' && !inYard(x, z)
      );
      if (!p) continue;
      const m = add(herbGeo, p.x, p.z, {
        ry: rand() * 6,
        s: 0.9 + rand() * 0.3,
        mat: swayMat(),
      });
      m.castShadow = false;
      const n: NodeObj = {
        id: makeId('node'),
        kind: 'herb',
        res: 'herb',
        x: p.x,
        z: p.z,
        r: 0.3,
        m,
        hp: 1,
        down: 0,
        shake: 0,
        s: m.scale.x,
      };
      m.userData.node = n;
      this.nodes.push(n);
    }

    // The removed campfire used one deterministic solid ID. Reserve it so
    // later scene-entity IDs keep matching the v1 placement manifest.
    makeId('solid');
    // It also occupied two scene-child slots (mesh and point light). Keep
    // empty groups in those positions so later scene-mesh paths stay stable.
    const removedCampfireSceneSlot = new THREE.Group();
    removedCampfireSceneSlot.name = 'removed-campfire-scene-slot';
    scene.add(removedCampfireSceneSlot);
    const removedCampfireLightSlot = new THREE.Group();
    removedCampfireLightSlot.name = 'removed-campfire-light-slot';
    scene.add(removedCampfireLightSlot);

    // Player Hero
    const hero = createWarrior();
    hero.scale.setScalar(0.34);
    hero.position.set(BEACH.x, 0, BEACH.z);
    hero.rotation.y = Math.PI;
    scene.add(hero);
    this.hero = hero;
    // An adventurer still has to pick a class; load the class rig after that.
    if (this.store.state.playerClass !== 'adventurer') {
      this.syncHeroSkin(true);
    }
    this.heroPlate = new MobaNameplate(false);
    scene.add(this.heroPlate.sprite);
    this.refreshClassAccent();

    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.5, 20),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.8,
      })
    );
    marker.rotation.x = -Math.PI / 2;
    marker.visible = false;
    scene.add(marker);
    this.marker = marker;

    const chipGeo = new THREE.TetrahedronGeometry(0.13);
    const chipMats: Record<string, THREE.MeshStandardMaterial> = {
      tree: new THREE.MeshStandardMaterial({ color: 0xd2a76b, flatShading: true }),
      ore: new THREE.MeshStandardMaterial({ color: 0xa9adb3, flatShading: true }),
      herb: new THREE.MeshStandardMaterial({ color: 0x5fe0a0, flatShading: true }),
      water: new THREE.MeshStandardMaterial({ color: 0x58c8ff, flatShading: true }),
    };

    // Interactables helper
    const usable = (
      x: number,
      z: number,
      reach: number,
      label: () => string,
      act: () => void,
      mesh?: THREE.Object3D,
      indoor = false
    ): UsableTarget => {
      const u: UsableTarget = {
        id: makeId('usable'),
        x,
        z,
        reach,
        label,
        act,
        indoor,
      };
      this.uses.push(u);
      if (mesh) {
        mesh.userData.use = u;
        this.usables.push(mesh);
      }
      return u;
    };

    // Spawn 3 Quest Giver NPCs
    (Object.keys(NPCS) as NpcId[]).forEach((id) => {
      const def = NPCS[id];
      const rig = createNpcMesh(def);
      scene.add(rig);
      block(def.x, def.z, 0.6);
      const u = usable(
        def.x,
        def.z,
        2.4,
        () => {
          const lang = this.store.state.settings?.language;
          return `${tr(lang, 'تحدّث مع', 'Talk to')} ${tNpc(lang, id).name}`;
        },
        () => this.openModal({ view: 'npc', arg: id }),
        rig
      );
      this.npcs.push({ id, rig, usable: u });
    });

    // Shadow Wolves (6)
    const barMat = (c: number) =>
      new THREE.SpriteMaterial({ color: c, depthTest: false });
    // Enemies Spawner (Wolves Lv 1-3, Goblins Lv 3-7, Golems Lv 10, Boss Golem Lv 15, Stags Lv 1-2)
    const spawnEnemy = (
      kind: EnemyKind,
      spot: { x: number; z: number },
      explicitLevel?: number
    ) => {
      const stat = ENEMY_STATS[kind];
      const level =
        explicitLevel ??
        stat.minLevel +
          Math.floor(rand() * (stat.maxLevel - stat.minLevel + 1));
      const lvlOffset = Math.max(0, level - stat.minLevel);
      const maxHp = stat.baseHp + lvlOffset * stat.hpPerLvl;
      const def = stat.baseDef + lvlOffset * stat.defPerLvl;
      const baseDmg = Math.round(stat.baseDmg + lvlOffset * stat.dmgPerLvl);
      const heavyDmg = Math.round(stat.heavyDmg + lvlOffset * stat.dmgPerLvl);
      const xpReward = stat.xp + lvlOffset * stat.xpPerLvl;

      const m =
        kind === 'goblin'
          ? createGoblin()
          : kind === 'boss_golem'
          ? createBossGolem()
          : kind === 'golem'
          ? createGolem()
          : kind === 'stag'
          ? createStag()
          : createWolf();
      m.scale.setScalar(stat.scale);
      m.position.set(spot.x, 0, spot.z);
      scene.add(m);
      const mats = new Set<THREE.MeshStandardMaterial>();
      const idx = this.wolves.length;
      m.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (mat.emissive) mats.add(mat);
          o.userData.wolf = idx;
        }
      });
      const plate = new MobaNameplate(Boolean(stat.isBoss));
      scene.add(plate.sprite);
      this.wolves.push({
        id: makeId('enemy'),
        kind,
        level,
        def,
        baseDmg,
        heavyDmg,
        xpReward,
        m,
        mats,
        plate,
        home: spot,
        hp: maxHp,
        maxHp,
        bossPhase: 2,
        dead: 0,
        flash: 0,
        cool: 600,
        hitIn: -1,
        dmg: 0,
        wander: null,
        wait: rand() * 3000,
        angry: false,
        slowUntil: 0,
        stunUntil: 0,
        lastCombatAt: -10000,
      });
    };

    // 6 Shadow Wolves in Forest (Lv 1, 2, 3)
    for (let i = 0; i < 6; i++) {
      const spot =
        place(
          2,
          7,
          (x, z) =>
            this.regionOf(x, z) === 'forest' &&
            !this.isSand(x, z) &&
            Math.hypot(x - BEACH.x, z - BEACH.z) > 15 &&
            this.wolves.every(
              (o) => Math.hypot(o.home.x - x, o.home.z - z) > 7
            )
        ) ||
        place(
          1.5,
          7,
          (x, z) =>
            this.regionOf(x, z) === 'forest' &&
            !this.isSand(x, z) &&
            Math.hypot(x - BEACH.x, z - BEACH.z) > 15
        );
      if (spot) spawnEnemy('wolf', spot, 1 + (i % 3));
    }

    // 4 Forest Goblins in Forest (Lv 3-7)
    const goblinLevels = [3, 4, 6, 7];
    for (let i = 0; i < 4; i++) {
      const spot = place(
        2,
        7,
        (x, z) =>
          this.regionOf(x, z) === 'forest' &&
          !this.isSand(x, z) &&
          Math.hypot(x - BEACH.x, z - BEACH.z) > 18 &&
          this.wolves.every((o) => Math.hypot(o.home.x - x, o.home.z - z) > 6)
      );
      if (spot) spawnEnemy('goblin', spot, goblinLevels[i]);
    }

    // 4 Volcanic Golems in Volcano (Lv 10)
    for (let i = 0; i < 4; i++) {
      const spot = place(
        2.5,
        8,
        (x, z) =>
          this.regionOf(x, z) === 'volcano' &&
          !this.isSand(x, z) &&
          Math.hypot(x - VOLCANO.x, z - VOLCANO.z) > 16 &&
          this.wolves.every((o) => Math.hypot(o.home.x - x, o.home.z - z) > 8)
      );
      if (spot) spawnEnemy('golem', spot, 10);
    }

    // 1 Elder Lava Golem Boss in Volcano (Lv 15, 3x segmented HP bar)
    {
      const bossSpot = place(
        3.5,
        10,
        (x, z) =>
          this.regionOf(x, z) === 'volcano' &&
          !this.isSand(x, z) &&
          Math.hypot(x - VOLCANO.x, z - VOLCANO.z) > 17 &&
          Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < 28
      );
      spawnEnemy('boss_golem', bossSpot || { x: VOLCANO.x - 16, z: VOLCANO.z + 10 }, 15);
    }

    // 5 Plains Stags in Plains (Lv 1-2)
    for (let i = 0; i < 5; i++) {
      const spot = place(
        2,
        7,
        (x, z) =>
          this.regionOf(x, z) === 'plains' &&
          !this.isSand(x, z) &&
          this.wolves.every((o) => Math.hypot(o.home.x - x, o.home.z - z) > 7)
      );
      if (spot) spawnEnemy('stag', spot, 1 + (i % 2));
    }

    // House Interior
    const part = (
      parts: MergePart[],
      x: number,
      z: number,
      o: { mat?: THREE.Material; y?: number; ry?: number; s?: number } = {}
    ) => add(merge(parts), ROOM.x + x, ROOM.z + z, o);
    {
      const floor: MergePart[] = [[box(10.4, 0.2, 8.4), 0x5c3c24, 0, -0.14, 0]];
      for (let i = 0; i < 13; i++) {
        floor.push([
          box(0.74, 0.08, 8),
          i % 2 ? 0x9c6b41 : 0x8f603a,
          -4.62 + i * 0.77,
          -0.03,
          0,
        ]);
      }
      part(floor, 0, 0).castShadow = false;
      const walls: MergePart[] = [];
      for (let i = 0; i < 7; i++) {
        const y = 0.22 + i * 0.42;
        const c = i % 2 ? 0x8a5a34 : 0x7a4e2e;
        walls.push(
          [cyl(0.22, 0.22, 10.4, 7), c, 0, y, -4.15, 0, Math.PI / 2],
          [cyl(0.22, 0.22, 8.4, 7), c, -5.15, y, 0, Math.PI / 2, 0]
        );
      }
      walls.push(
        [cyl(0.3, 0.3, 3.2, 8), 0x5c3c24, -5.15, 1.5, -4.15],
        [cyl(0.28, 0.28, 3, 8), 0x5c3c24, 5.15, 1.4, -4.15],
        [cyl(0.28, 0.28, 3, 8), 0x5c3c24, -5.15, 1.4, 4.15],
        [box(10.4, 0.28, 0.3), 0x5c3c24, 0, 0.1, 4.15],
        [box(0.3, 0.28, 8.4), 0x5c3c24, 5.15, 0.1, 0]
      );
      part(walls, 0, 0);
      part(
        [
          [box(2.2, 1.6, 0.2), 0x5a3b27, 0, 1.75, 0],
          [box(1.9, 1.3, 0.24), 0x9fd8f2, 0, 1.75, 0.02],
          [box(1.9, 0.4, 0.26), 0x6fae45, 0, 1.3, 0.03],
          [box(0.1, 1.3, 0.3), 0x5a3b27, 0, 1.75, 0.04],
          [box(1.9, 0.1, 0.3), 0x5a3b27, 0, 1.78, 0.04],
          [box(2.4, 0.14, 0.45), 0x8a5a34, 0, 0.94, 0.12],
          [box(0.32, 1.7, 0.14), 0xb4473a, -1.24, 1.72, 0.18],
          [box(0.32, 1.7, 0.14), 0xb4473a, 1.24, 1.72, 0.18],
        ],
        -0.4,
        -3.96
      );
      part(
        [
          [box(3, 0.04, 2.2), 0xa8453a, 0, 0.03, 0],
          [box(2.5, 0.05, 1.7), 0xd9a35c, 0, 0.035, 0],
          [box(1.8, 0.06, 1.1), 0x7d2d25, 0, 0.04, 0],
          [box(1.5, 0.04, 0.5), 0x6d5a3a, 1, 0.03, 3.7],
        ],
        0,
        0
      ).castShadow = false;

      // Bed (decorative)
      part(
        [
          [box(1.9, 0.35, 3), 0x6d4a2c, 0, 0.3, 0],
          [box(1.75, 0.25, 2.85), 0xf0e6d2, 0, 0.58, 0],
          [box(1.8, 0.16, 1.8), 0x3f6fa8, 0, 0.74, 0.52],
          [box(1.2, 0.2, 0.6), 0xffffff, 0, 0.8, -1.05],
          [box(1.9, 1.2, 0.2), 0x5c3c24, 0, 0.7, -1.55],
          [box(1.9, 0.7, 0.2), 0x5c3c24, 0, 0.45, 1.55],
        ],
        -3.9,
        1.4
      );
      for (const z of [0.4, 1.4, 2.4]) block(ROOM.x - 3.9, ROOM.z + z, 0.8);

      // Storage Chest
      const chest = part(
        [
          [box(1.6, 0.75, 0.95), 0x8a5a34, 0, 0.38, 0],
          [cyl(0.48, 0.48, 1.6, 10), 0x9a6a40, 0, 0.76, 0, 0, Math.PI / 2],
          [box(0.14, 0.8, 1), 0x4a4a52, -0.55, 0.4, 0],
          [box(0.14, 0.8, 1), 0x4a4a52, 0.55, 0.4, 0],
          [box(0.26, 0.32, 0.1), 0xe8c84a, 0, 0.68, 0.52],
        ],
        -3.4,
        -3.3
      );
      block(ROOM.x - 3.4, ROOM.z - 3.3, 0.85);
      usable(
        ROOM.x - 3.4,
        ROOM.z - 3.3,
        1.75,
        () => tr(this.store.state.settings?.language, 'افتح الصندوق', 'Open Chest'),
        () => this.openModal({ view: 'chest' }),
        chest,
        true
      );

      // Crafting Table
      const table = part(
        [
          [box(2.2, 0.18, 1.15), 0xb07d4a, 0, 0.92, 0],
          [box(0.16, 0.9, 0.16), 0x6d4a2c, -0.95, 0.45, -0.42],
          [box(0.16, 0.9, 0.16), 0x6d4a2c, 0.95, 0.45, -0.42],
          [box(0.16, 0.9, 0.16), 0x6d4a2c, -0.95, 0.45, 0.42],
          [box(0.16, 0.9, 0.16), 0x6d4a2c, 0.95, 0.45, 0.42],
          [box(1.9, 0.1, 0.9), 0x8a6038, 0, 0.35, 0],
          [box(0.5, 0.18, 0.18), 0x8d9298, -0.5, 1.1, 0.1],
          [box(0.09, 0.09, 0.6), 0x6d4a2c, -0.5, 1.06, 0.35],
          [box(0.9, 0.04, 0.12), 0xb8bcc4, 0.4, 1.03, -0.15],
          [box(0.16, 0.07, 0.25), 0x6d4a2c, 0.9, 1.04, -0.15],
          [box(0.6, 0.14, 0.3), 0xd2a76b, 0.35, 1.08, 0.3],
          [box(0.5, 0.5, 0.5), 0x7a5232, 0.55, 0.62, 0],
        ],
        1.9,
        -3.3
      );
      block(ROOM.x + 1.45, ROOM.z - 3.3, 0.7);
      block(ROOM.x + 2.35, ROOM.z - 3.3, 0.7);
      usable(
        ROOM.x + 1.9,
        ROOM.z - 3.3,
        1.85,
        () => tr(this.store.state.settings?.language, 'طاولة التصنيع', 'Crafting Bench'),
        () => this.openModal({ view: 'craft' }),
        table,
        true
      );

      // Cooking Oven
      const oven = part(
        [
          [box(1.7, 1.25, 1.2), 0x8d8a86, 0, 0.62, 0],
          [box(1.85, 0.16, 1.35), 0x6f6c69, 0, 1.33, 0],
          [box(0.8, 0.65, 0.1), 0x1c1817, 0, 0.55, 0.6],
          [cone(0.22, 0.5, 6), 0xff8a24, -0.12, 0.5, 0.64],
          [cone(0.15, 0.36, 6), 0xffd23a, 0.16, 0.44, 0.66],
          [box(0.55, 1.7, 0.55), 0x7a7774, 0.5, 2.2, -0.25],
          [cyl(0.36, 0.28, 0.38, 10), 0x2f2f36, -0.3, 1.6, 0.1],
          [cyl(0.3, 0.3, 0.05, 10), 0xc9763a, -0.3, 1.8, 0.1],
        ],
        3.9,
        -3.2
      );
      block(ROOM.x + 3.9, ROOM.z - 3.2, 0.95);
      usable(
        ROOM.x + 3.9,
        ROOM.z - 3.2,
        1.9,
        () => tr(this.store.state.settings?.language, 'اطبخ في الفرن', 'Use Cooking Stove'),
        () => this.openModal({ view: 'cook' }),
        oven,
        true
      );

      // Shelf & Plant
      part(
        [
          [box(0.4, 0.1, 1.8), 0x8a5a34, 0, 1.7, 0],
          [cyl(0.13, 0.16, 0.3, 8), 0xc9763a, 0, 1.9, -0.55],
          [cyl(0.11, 0.11, 0.4, 8), 0x4f8fb0, 0, 1.95, 0],
          [ico(0.18), 0x55a845, 0, 1.93, 0.55],
        ],
        -4.82,
        -1.8
      );
      part(
        [
          [cyl(0.28, 0.2, 0.45, 8), 0xb4633a, 0, 0.22, 0],
          [blob(0.42), 0x3f9a3f, 0, 0.8, 0],
        ],
        4.5,
        2.9
      );
      block(ROOM.x + 4.5, ROOM.z + 2.9, 0.4);
    }

    const ovenLight = new THREE.PointLight(0xff9a3a, 1.5, 6);
    ovenLight.position.set(ROOM.x + 3.9, 1, ROOM.z - 2.2);
    scene.add(ovenLight);

    const doorOut = { x: house.x, z: house.z + 4.3 };
    const doorIn = { x: ROOM.x + 1, z: ROOM.z + 3.2 };
    usable(
      doorOut.x,
      doorOut.z,
      1.3,
      () => tr(this.store.state.settings?.language, 'ادخل البيت', 'Enter House'),
      () => this.travel(true),
      house.mesh
    );
    const doorMat = add(box(1.5, 0.06, 0.7), doorIn.x, ROOM.z + 3.75, {
      mat: new THREE.MeshStandardMaterial({ color: 0xe8c84a }),
    });
    usable(
      doorIn.x,
      ROOM.z + 3.5,
      1.1,
      () => tr(this.store.state.settings?.language, 'اخرج من البيت', 'Exit to Island'),
      () => this.travel(false),
      doorMat,
      true
    );

    // Well
    const WELL = { x: FARM.x + 6, z: FARM.z + 2 };
    {
      const stone = lowMat();
      stone.side = THREE.DoubleSide;
      const wall = merge([
        [new THREE.CylinderGeometry(1.15, 1.22, 1, 14, 2, true), 0x8d8a86, 0, 0.5],
        [new THREE.CylinderGeometry(0.96, 0.96, 1, 14, 2, true), 0x55524f, 0, 0.5],
      ]);
      const m = add(wall, WELL.x, WELL.z, { mat: stone });
      const rim: MergePart[] = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        rim.push([
          box(0.46, 0.17, 0.27).rotateY(Math.PI / 2 - a),
          i % 2 ? 0xa39f9a : 0x938f8a,
          Math.cos(a) * 1.07,
          1.04,
          Math.sin(a) * 1.07,
        ]);
      }
      rim.push(
        [cyl(0.09, 0.11, 2.9, 6), 0x6d4a2c, -1.25, 1.45, 0],
        [cyl(0.09, 0.11, 2.9, 6), 0x6d4a2c, 1.25, 1.45, 0],
        [cyl(0.07, 0.07, 2.7, 8), 0x8a6038, 0, 2.55, 0, 0, Math.PI / 2],
        [box(3, 0.12, 0.9), 0xa63f32, 0, 3.2, -0.38, -0.5],
        [box(3, 0.12, 0.9), 0xa63f32, 0, 3.2, 0.38, 0.5]
      );
      const top = add(merge(rim), WELL.x, WELL.z);
      block(WELL.x, WELL.z, 1.3);
      const wellUse = usable(
        WELL.x,
        WELL.z,
        2.4,
        () =>
          `${tr(this.store.state.settings?.language, 'اجلب الماء', 'Draw Water')} (${Math.floor(this.store.state.well)}/30)`,
        () => this.fetchWaterFn(),
        m
      );
      top.userData.use = wellUse;
      this.usables.push(top);
    }

    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.001, 0.95, 28, 7),
      new THREE.MeshStandardMaterial({
        color: 0x35b6dd,
        emissive: 0x0b3a4a,
        flatShading: true,
        roughness: 0.2,
        side: THREE.DoubleSide,
      })
    );
    ripple.geometry.rotateX(-Math.PI / 2);
    ripple.position.set(WELL.x, 0.8, WELL.z);
    scene.add(ripple);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 0.9, 24),
      new THREE.MeshBasicMaterial({
        color: 0xe6fbff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);

    const bucket = new THREE.Group();
    bucket.add(
      new THREE.Mesh(
        merge([
          [cyl(0.27, 0.2, 0.38, 10), 0x8a6038, 0, 0, 0],
          [cyl(0.28, 0.28, 0.06, 10), 0x4a4a52, 0, 0.1, 0],
          [cyl(0.235, 0.235, 0.03, 10), 0x35b6dd, 0, 0.18, 0],
        ]),
        lowMat()
      )
    );
    const rope = new THREE.Mesh(
      cyl(0.02, 0.02, 1, 5),
      new THREE.MeshStandardMaterial({ color: 0xc9a066 })
    );
    bucket.position.set(WELL.x, 1.8, WELL.z);
    scene.add(bucket, rope);

    this.fetchWaterFn = () => {
      const n = Math.min(10, Math.floor(this.store.state.well));
      if (this.wellDraw > 0) return;
      if (!n) {
        this.store.say('البئر فارغة. انتظر قليلاً');
        return;
      }
      this.store.state.well -= n;
      this.wellDraw = 1400;
      this.wellSplash = 1600;
      this.store.gainItem('water', n);
      this.store.say(`+${n} ماء`);
    };

    // Plots (9 -> 24)
    const soilDry = new THREE.MeshStandardMaterial({ color: 0x8d6238, roughness: 1 });
    const soilWet = new THREE.MeshStandardMaterial({ color: 0x4f321d, roughness: 0.8 });
    const soilLocked = new THREE.MeshStandardMaterial({ color: 0x6f9446, roughness: 1 });
    const leaves = (
      n: number,
      len: number,
      wide: number,
      rise: number,
      droop: number,
      c: [number, number]
    ): MergePart[] =>
      Array.from({ length: n }, (_, i) => [
        blade(len, wide, rise, droop, (i * Math.PI * 2) / n + 0.3),
        i % 2 ? c[0] : c[1],
        0,
        0.02,
        0,
      ]);
    const stalks = (c: number, head: number): MergePart[] => {
      const p: MergePart[] = [];
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4;
        const r = i ? 0.17 : 0;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        p.push(
          [cyl(0.014, 0.022, 0.75, 4), c, x, 0.38, z],
          [cone(0.055, 0.24, 5), head, x, 0.84, z]
        );
      }
      return p;
    };
    const young: Record<CropId, THREE.BufferGeometry> = {
      lettuce: merge(leaves(5, 0.2, 0.08, 0.18, 0.05, [0x7fc24e, 0x9bd65f])),
      carrot: merge(leaves(6, 0.2, 0.035, 0.3, 0.06, [0x4f9a35, 0x6cb445])),
      wheat: merge(stalks(0x5aa83e, 0x7fc24e)),
      tomato: merge([
        [cyl(0.025, 0.035, 0.5, 5), 0x3f8636, 0, 0.25],
        [blob(0.22), 0x4f9a35, 0, 0.45],
      ]),
    };
    const ripe: Record<CropId, THREE.BufferGeometry> = {
      lettuce: merge([
        ...leaves(8, 0.36, 0.17, 0.22, 0.12, [0x7fc24e, 0x9bd65f]),
        ...leaves(5, 0.2, 0.11, 0.3, 0.03, [0xb5e676, 0xcdf08e]),
        [blob(0.15), 0xcdf08e, 0, 0.17],
      ]),
      carrot: merge([
        ...leaves(9, 0.36, 0.045, 0.65, 0.2, [0x4f9a35, 0x6cb445]),
        [cone(0.13, 0.26, 8), 0xf08a28, 0, 0.08, 0, Math.PI, 0],
        [cyl(0.125, 0.12, 0.07, 8), 0xf08a28, 0, 0.23],
      ]),
      wheat: merge(stalks(0xcfa93a, 0xf0d25a)),
      tomato: merge([
        [cyl(0.03, 0.045, 0.85, 5), 0x8a6038, 0, 0.42],
        [blob(0.3), 0x3f8636, 0, 0.52],
        [blob(0.22), 0x55a845, 0.1, 0.8],
        [ico(0.11), 0xe0372b, 0.26, 0.5, 0.14],
        [ico(0.1), 0xe0372b, -0.2, 0.64, 0.2],
        [ico(0.1), 0xf0502f, 0.12, 0.9, 0.14],
        [ico(0.09), 0xe0372b, 0.08, 0.4, 0.3],
      ]),
    };
    const cropMat = lowMat();
    cropMat.side = THREE.DoubleSide;
    const dropMark = new THREE.MeshBasicMaterial({ color: 0x58c8ff });
    const ripeMark = new THREE.MeshBasicMaterial({ color: 0xffe14a });

    this.spawnBurstFn = (p, kind) => {
      for (let i = 0; i < 10; i++) {
        const m = new THREE.Mesh(chipGeo, chipMats[kind]);
        m.position.set(p.x + (rand() - 0.5), 0.8, p.z + (rand() - 0.5));
        scene.add(m);
        this.chips.push({
          id: makeId('chip'),
          m,
          v: new THREE.Vector3(rand() - 0.5, rand() * 0.6, rand() - 0.5).multiplyScalar(0.006),
          life: 600,
        });
      }
    };

    const plots: {
      id: string;
      i: number;
      x: number;
      z: number;
      soil: THREE.Mesh;
      plants: THREE.Mesh[];
      mark: THREE.Mesh;
    }[] = [];
    const SPOTS: [number, number][] = [];
    for (const col of [3, 4, 5]) for (const r of [0, 1, 2]) SPOTS.push([col, r]);
    for (const col of [2, 1, 0]) for (const r of [0, 1, 2]) SPOTS.push([col, r]);
    for (let col = 5; col >= 0; col--) SPOTS.push([col, 3]);

    const isRipe = (s: { c: CropId | null; g: number }) =>
      Boolean(s.c && s.g >= CROPS[s.c].min * 60);
    const timeLeft = (s: { c: CropId | null; g: number }) => {
      if (!s.c) return '0:00';
      const t = Math.ceil(CROPS[s.c].min * 60 - s.g);
      return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    };

    SPOTS.forEach(([col, r], i) => {
      const x = FARM.x - 12.4 + col * 2.1;
      const z = FARM.z + 1 + r * 2.1;
      const soil = add(box(1.8, 0.14, 1.8), x, z, { y: 0.05, mat: soilLocked });
      if (import.meta.env.DEV) {
        registerRuntimePlacement(soil, {
          id: `plot-${i}`,
          type: 'farm-plot',
          properties: { index: i, column: col, row: r },
        });
      }
      soil.castShadow = false;
      for (const d of [-0.45, 0, 0.45]) {
        const f = new THREE.Mesh(box(1.6, 0.06, 0.2), soil.material);
        f.position.set(0, 0.09, d);
        soil.add(f);
      }
      const plants = [
        [-0.42, -0.42],
        [0.42, -0.42],
        [-0.42, 0.42],
        [0.42, 0.42],
      ].map(([dx, dz], k) => {
        const m = new THREE.Mesh(young.lettuce, cropMat);
        m.position.set(x + dx, 0.18, z + dz);
        m.rotation.y = k * 1.7 + i;
        m.visible = false;
        m.castShadow = true;
        scene.add(m);
        return m;
      });
      const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), dropMark);
      mark.visible = false;
      scene.add(mark);
      const pObj = { id: `plot-${i}`, i, x, z, soil, plants, mark };
      plots.push(pObj);

      usable(
        x,
        z,
        1,
        () => {
          const lang = this.store.state.settings?.language;
          const s = this.store.state.plots[i];
          if (i >= this.store.state.open) {
            const c = PLOT_COST[(this.store.state.open - 9) / 3];
            return tr(lang, `افتح 3 أحواض (${c} ذهبية)`, `Unlock 3 Plots (${c}G)`);
          }
          if (!s.c) return tr(lang, 'ازرع', 'Plant');
          if (isRipe(s)) return `${tr(lang, 'احصد', 'Harvest')} ${tItem(lang, s.c)}`;
          return s.w
            ? `${tItem(lang, s.c)} ${tr(lang, 'ينمو', 'growing')} ${timeLeft(s)}`
            : `${tr(lang, 'اسق', 'Water')} ${tItem(lang, s.c)}`;
        },
        () => {
          const s = this.store.state.plots[i];
          if (i >= this.store.state.open) {
            this.store.unlockPlots();
          } else if (!s.c) {
            this.openModal({ view: 'seed', arg: i });
          } else if (isRipe(s)) {
            const res = this.store.harvestPlot(i);
            if (res) this.spawnBurstFn(pObj, 'herb');
          } else if (!s.w) {
            if (this.store.waterPlot(i)) this.spawnBurstFn(pObj, 'water');
          } else {
            this.store.say('ينمو… ' + timeLeft(s));
          }
        },
        soil
      );
    });

    // Market stall
    {
      const x = FARM.x + 7.5;
      const z = FARM.z + 9.5;
      const m = add(
        merge([
          [box(2.4, 1, 0.9), 0x8a5a34, 0, 0.5, 0],
          [box(2.6, 0.14, 1.1), 0xb07d4a, 0, 1.05, 0],
          [cyl(0.08, 0.08, 2.5, 6), 0x6d4a2c, -1.2, 1.25, -0.45],
          [cyl(0.08, 0.08, 2.5, 6), 0x6d4a2c, 1.2, 1.25, -0.45],
          ...[-1.05, -0.35, 0.35, 1.05].map(
            (dx, i): MergePart => [
              box(0.7, 0.1, 1.5),
              i % 2 ? 0xf0e6d2 : 0xc8402f,
              dx,
              2.5,
              0,
              0.2,
              0,
            ]
          ),
          [ico(0.18), 0xf08a28, -0.7, 1.28, 0.1],
          [ico(0.18), 0xe0372b, -0.3, 1.26, 0.2],
          [blob(0.24), 0x7fc24e, 0.25, 1.3, 0.1],
          [cyl(0.2, 0.2, 0.3, 8), 0xd9b83f, 0.75, 1.27, 0.1],
        ]),
        x,
        z
      );
      block(x - 0.6, z, 0.8);
      block(x + 0.6, z, 0.8);
      usable(
        x,
        z,
        2.1,
        () => tr(this.store.state.settings?.language, 'كشك السوق', 'Market Stall'),
        () => this.openModal({ view: 'shop' }),
        m
      );
    }

    // Raycasting & Pointer movement
    const ray = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    const pick = (e: PointerEvent, dragging: boolean) => {
      if (this.currentModal || this.dead) return;
      const r = this.renderer.domElement.getBoundingClientRect();
      mouse.set(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1
      );
      ray.setFromCamera(mouse, cam);

      if (!dragging) {
        const bite = ray.intersectObjects(
          this.wolves.filter((o) => !o.dead).map((o) => o.m),
          true
        )[0];
        if (bite) {
          const found = this.wolves.find((o) =>
            o.m.getObjectById(bite.object.id)
          );
          if (found) {
            this.job = found;
            this.goal = { x: found.m.position.x, z: found.m.position.z };
            this.marker.position.set(this.goal.x, 0.05, this.goal.z);
            this.marker.visible = true;
            return;
          }
        }

        const used = ray.intersectObjects(
          this.usables.filter((m) => m.userData.use?.indoor === this.indoors),
          true
        )[0];
        if (used) {
          let o: THREE.Object3D | null = used.object;
          while (o && !o.userData.use) o = o.parent;
          if (o?.userData.use) {
            const u = o.userData.use as UsableTarget;
            this.job = { x: u.x, z: u.z, use: u };
            this.goal = { x: u.x, z: u.z };
            this.marker.position.set(u.x, 0.2, u.z);
            this.marker.visible = true;
            return;
          }
        }

        if (!this.indoors) {
          const gatherTargets: THREE.Object3D[] = [
            ...this.trees.filter((t) => !t.down).map((t) => t.m),
            ...this.nodes.filter((n) => !n.down).map((n) => n.m),
          ];
          const hit = ray.intersectObjects(gatherTargets)[0];
          if (hit) {
            const target =
              (hit.object.userData.tree as TreeObj) ||
              (hit.object.userData.node as NodeObj);
            if (target) {
              this.job = target;
              this.goal = { x: target.x, z: target.z };
              this.marker.position.set(target.x, 0.05, target.z);
              this.marker.visible = true;
              return;
            }
          }
        }
      }

      const p = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, p)) {
        this.job = null;
        this.goal = { x: p.x, z: p.z };
        this.marker.position.set(p.x, 0.05, p.z);
        this.marker.visible = true;
      }
    };

    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.style.outline = 'none';
    this.renderer.domElement.onpointerdown = (e) => {
      if (document.activeElement instanceof HTMLButtonElement) {
        document.activeElement.blur();
      }
      this.renderer.domElement.focus({ preventScroll: true });
      this.held = true;
      this.downAt = performance.now();
      pick(e, false);
    };
    this.renderer.domElement.onpointermove = (e) => {
      if (this.held && performance.now() - this.downAt > 200) pick(e, true);
    };
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('pointercancel', this.onPointerUpBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onVisibilityChangeBound);

    // Resize observer
    const resize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const a = w / Math.max(1, h);
      const half = a < 1 ? (6 / a) * 0.9 : 6;
      this.renderer.setSize(w, h);
      Object.assign(cam, {
        left: -half * a,
        right: half * a,
        top: half,
        bottom: -half,
      });
      cam.updateProjectionMatrix();
    };
    this.resizeObserver = new ResizeObserver(resize);
    this.resizeObserver.observe(this.container);
    resize();

    // Base minimap offscreen canvas
    const baseMap = document.createElement('canvas');
    baseMap.width = baseMap.height = 208;
    const toMap = (v: number) => 104 + v * 1.55;
    {
      const g = baseMap.getContext('2d');
      if (g) {
        const tint: Record<string, string> = {
          forest: '#4f8f3a',
          plains: '#b9bf55',
          farm: '#8fbf6a',
          volcano: '#6a5550',
        };
        for (let x = -66; x < 66; x += 1.5) {
          for (let z = -66; z < 66; z += 1.5) {
            if (this.insideIsland(x, z, 0)) {
              g.fillStyle = this.isSand(x, z)
                ? '#e4cf94'
                : tint[this.regionOf(x, z)];
              g.fillRect(toMap(x), toMap(z), 3, 3);
            }
          }
        }
        g.fillStyle = '#ff6a14';
        g.beginPath();
        g.arc(toMap(VOLCANO.x), toMap(VOLCANO.z), 9, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#a63f32';
        g.fillRect(toMap(house.x) - 8, toMap(house.z) - 6, 16, 12);
        g.strokeStyle = '#5a3b27';
        g.lineWidth = 2;
        g.strokeRect(toMap(FARM.x - 15), toMap(FARM.z - 15), 46, 46);
      }
    }

    const damageWolf = (
      o: WolfEntity,
      dmgAmount: number,
      opts: {
        healOnHit?: boolean;
        isBasic?: boolean;
        stunMs?: number;
        slowMs?: number;
        vfxColor?: number;
        knockback?: number;
        heavy?: boolean;
      } = {}
    ) => {
      if (o.dead) return;
      const lang = this.store.state.settings?.language;
      // Apply Enemy DEF mitigation + Player Crit Chance
      const enemyMit = o.def / (o.def + 55);
      let finalDmg = Math.max(2, Math.round(dmgAmount * (1 - enemyMit)));
      let isCrit = Boolean(opts.heavy);
      let critPrefix = '';
      if (this.clock < this.stealthUntil) {
        finalDmg = Math.round(finalDmg * 2);
        this.stealthUntil = 0;
        isCrit = true;
        critPrefix = tr(lang, 'تخفٍّ ', 'Stealth ');
        this.hintText = tr(lang, 'ضربة تخفٍّ مضاعفة!', 'Double Stealth Strike!');
      } else if (this.crouching) {
        finalDmg = Math.round(finalDmg * 1.25);
        this.crouching = false;
        isCrit = true;
        critPrefix = tr(lang, 'مباغتة ', 'Ambush ');
        this.hintText = tr(lang, 'ضربة تسلل مباغتة (+25%)!', 'Ambush Strike (+25%)!');
      } else if (Math.random() < this.store.getCritChance()) {
        finalDmg = Math.round(finalDmg * 1.5);
        isCrit = true;
        critPrefix = tr(lang, 'حرجة ', 'CRIT ');
      }
      o.hp -= finalDmg;
      o.flash = 180;
      o.angry = true;
      o.lastCombatAt = this.clock;
      this.lastCombatAt = this.clock;

      // Boss Golem Phase Shockwave on crossing 2/3 or 1/3 HP
      if (o.kind === 'boss_golem' && o.hp > 0) {
        const curPhase = o.hp > (o.maxHp * 2) / 3 ? 2 : o.hp > o.maxHp / 3 ? 1 : 0;
        if (curPhase < o.bossPhase) {
          o.bossPhase = curPhase;
          this.vfx.spawnShockwave(o.m.position.x, o.m.position.z, 0xff6a1f, {
            y: 0.25,
            startScale: 0.6,
            endScale: 4.5,
            duration: 500,
            opacity: 0.95,
            thin: true,
          });
          this.impactShake = Math.max(this.impactShake, 5.2);
          this.hintText = tr(
            lang,
            'غضب ملك الحمم! انكسر شريط صحة!',
            'Elder Golem Enraged! HP bar broken!'
          );
        }
      }

      // Knockback push away from hero
      const wx = o.m.position.x;
      const wz = o.m.position.z;
      const kdx = wx - hero.position.x;
      const kdz = wz - hero.position.z;
      const kd = Math.hypot(kdx, kdz) || 1;
      const kb = opts.knockback ?? 0.3;
      const nx = wx + (kdx / kd) * kb;
      const nz = wz + (kdz / kd) * kb;
      if (this.insideIsland(nx, nz, 1) && !this.isSand(nx, nz)) {
        o.m.position.x = nx;
        o.m.position.z = nz;
      }

      // Hit VFX (sparks + shockwave + floating damage number + micro camera shake)
      const hitColor =
        opts.vfxColor ??
        (isCrit
          ? 0xffd45e
          : opts.healOnHit
          ? 0x3ce0a3
          : opts.stunMs
          ? 0xffe066
          : opts.slowMs
          ? 0x7fd8ff
          : 0xff5a36);
      this.vfx.spawnHitImpact(o.m.position.x, o.m.position.z, hitColor, {
        heavy: Boolean(opts.heavy || opts.stunMs || opts.healOnHit),
        isCrit,
      });
      playSfx(isCrit ? 'crit' : 'hit', this.store.state.settings?.soundEnabled ?? true);
      const dmgTextColor = isCrit
        ? '#ffd45e'
        : opts.healOnHit
        ? '#45e696'
        : opts.slowMs
        ? '#7fd8ff'
        : '#ffffff';
      this.vfx.spawnFloatingTextAt(
        o.m.position.x,
        2.35,
        o.m.position.z,
        `${critPrefix}-${finalDmg}${isCrit ? '!' : ''}`,
        dmgTextColor,
        isCrit ? 1.22 : 1.0
      );
      this.impactShake = Math.max(this.impactShake, isCrit ? 3.8 : 1.9);

      if (opts.stunMs) {
        o.stunUntil = Math.max(o.stunUntil, this.clock + opts.stunMs);
        this.vfx.spawnShockwave(o.m.position.x, o.m.position.z, 0xffe066, {
          y: 1.5,
          startScale: 0.25,
          endScale: 1.3,
          duration: 360,
          opacity: 0.9,
          thin: true,
        });
        this.vfx.spawnFloatingTextAt(
          o.m.position.x,
          2.85,
          o.m.position.z,
          tr(lang, 'إغماء!', 'Stun!'),
          '#ffe066',
          0.92
        );
      }
      if (opts.slowMs) {
        o.slowUntil = Math.max(o.slowUntil, this.clock + opts.slowMs);
        this.vfx.spawnFloatingTextAt(
          o.m.position.x,
          2.85,
          o.m.position.z,
          tr(lang, 'إبطاء', 'Slow'),
          '#7fd8ff',
          0.9
        );
      }
      if (opts.isBasic) {
        const wDef = this.store.getWeaponDef();
        this.resource = Math.min(
          this.store.getMaxResource(),
          this.resource + wDef.basicGain
        );
        this.ultCharge = Math.min(100, this.ultCharge + 12);
      }
      if (opts.healOnHit) {
        const healed = Math.round(finalDmg * 0.4);
        this.hp = Math.min(this.store.getMaxHp(), this.hp + healed);
        this.vfx.spawnHomingOrbs(o.m.position.x, o.m.position.z, 0x3ce0a3, 5);
        this.vfx.spawnFloatingTextAt(
          hero.position.x,
          2.55,
          hero.position.z,
          `+${healed}`,
          '#45e696',
          1.05
        );
      }
      if (o.hp <= 0) {
        o.dead = 1;
        o.plate.sprite.visible = false;
        this.vfx.spawnDeathBurst(o.m.position.x, o.m.position.z);
        this.impactShake = Math.max(
          this.impactShake,
          o.kind === 'boss_golem' ? 7.2 : o.kind === 'golem' ? 5.6 : 4.4
        );
        if (this.job === o) {
          this.job = null;
          this.goal = null;
          this.marker.visible = false;
        }
        const stat = ENEMY_STATS[o.kind];
        const eName = tr(lang, stat.name, stat.nameEn);
        let lootSummary = '';
        if (o.kind === 'goblin') {
          const gold = 16 + ((rand() * 12) | 0) + o.level * 2;
          const wood = 1 + ((rand() * 2) | 0);
          this.store.state.gold += gold;
          this.store.state.items.wood = (this.store.state.items.wood || 0) + wood;
          this.store.state.items.ore = (this.store.state.items.ore || 0) + 1;
          lootSummary = `+${gold} ${tr(lang, 'ذهبية', 'G')}, +${wood} ${tItem(lang, 'wood')}, +1 ${tItem(lang, 'ore')}`;
        } else if (o.kind === 'boss_golem') {
          const gold = 95 + ((rand() * 45) | 0);
          const stone = 5 + ((rand() * 4) | 0);
          const ore = 6 + ((rand() * 4) | 0) + this.store.getCraftBonusYield('mining');
          this.store.state.gold += gold;
          this.store.state.items.stone = (this.store.state.items.stone || 0) + stone;
          this.store.state.items.ore = (this.store.state.items.ore || 0) + ore;
          this.store.gainCraftXp('mining', 55);
          lootSummary = `+${gold} ${tr(lang, 'ذهبية', 'G')}, +${stone} ${tItem(lang, 'stone')}, +${ore} ${tItem(lang, 'ore')}`;
        } else if (o.kind === 'golem') {
          const gold = 28 + ((rand() * 16) | 0);
          const stone = 2 + ((rand() * 2) | 0);
          const bonusOre = this.store.getCraftBonusYield('mining');
          const ore = 2 + ((rand() * 2) | 0) + bonusOre;
          this.store.state.gold += gold;
          this.store.state.items.stone = (this.store.state.items.stone || 0) + stone;
          this.store.state.items.ore = (this.store.state.items.ore || 0) + ore;
          this.store.gainCraftXp('mining', 22);
          lootSummary = `+${gold} ${tr(lang, 'ذهبية', 'G')}, +${stone} ${tItem(lang, 'stone')}, +${ore} ${tItem(lang, 'ore')}`;
        } else if (o.kind === 'stag') {
          const gold = 4 + ((rand() * 5) | 0);
          const meat = 2 + ((rand() * 2) | 0);
          const bonusHide = this.store.getCraftBonusYield('skinning');
          const hide = 2 + bonusHide;
          this.store.state.gold += gold;
          this.store.state.items.meat = (this.store.state.items.meat || 0) + meat;
          this.store.state.items.hide = (this.store.state.items.hide || 0) + hide;
          this.store.gainCraftXp('skinning', 16);
          lootSummary = `+${gold} ${tr(lang, 'ذهبية', 'G')}, +${meat} ${tItem(lang, 'meat')}, +${hide} ${tItem(lang, 'hide')}`;
        } else {
          const gold = 8 + ((rand() * 7) | 0) + o.level * 2;
          const meat = 1 + ((rand() * 2) | 0);
          const bonusHide = this.store.getCraftBonusYield('skinning');
          const hide = 1 + bonusHide;
          this.store.state.gold += gold;
          this.store.state.items.meat = (this.store.state.items.meat || 0) + meat;
          this.store.state.items.hide = (this.store.state.items.hide || 0) + hide;
          this.store.gainCraftXp('skinning', 14);
          lootSummary = `+${gold} ${tr(lang, 'ذهبية', 'G')}, +${meat} ${tItem(lang, 'meat')}, +${hide} ${tItem(lang, 'hide')}`;
        }
        this.store.recordEvent('kill', o.kind, 1);
        const xpLogs = this.store.gainPlayerXp(o.xpReward);
        this.hintText = `${tr(lang, 'سقط', 'Defeated')} ${eName} (Lv ${o.level}): ${lootSummary}${
          this.store.isXpLockedAt20() ? '' : ` · +${o.xpReward} XP`
        }${xpLogs.length ? ` · ${xpLogs[0]}` : ''}`;
        this.store.save();
        this.store.notify();
        this.emitHud();
      }
    };

    const strike = (h: PendingStrike) => {
      const x = hero.position.x + Math.sin(this.facing) * h.ahead;
      const z = hero.position.z + Math.cos(this.facing) * h.ahead;
      if (h.vfxSlash) {
        this.vfx.spawnSlashArc(hero.position.x, hero.position.z, this.facing, h.vfxSlash.color, {
          wide: h.vfxSlash.wide,
          tilt: h.vfxSlash.tilt,
          scale: h.vfxSlash.scale,
          spinSign: h.vfxSlash.spinSign,
        });
      }
      if (h.vfxRing) {
        this.vfx.spawnShockwave(x, z, h.vfxRing, {
          y: 0.2,
          startScale: 0.5,
          endScale: h.r * 1.05,
          duration: 380,
          opacity: 0.9,
          thin: true,
        });
      }
      if (h.vfxSpikes) {
        this.vfx.spawnSparks(x, 0.35, z, h.vfxSpikes, 10, {
          spike: true,
          speed: 0.007,
          upBias: 0.0085,
          gravity: 0.000024,
          scale: 1.35,
          duration: 440,
        });
      }
      if (h.vfxShake) {
        this.impactShake = Math.max(this.impactShake, h.vfxShake);
      }

      const buffMult =
        this.bloodRageUntil > this.clock
          ? 1.35
          : this.warcryUntil > this.clock
          ? 1.25
          : 1;
      const dmg = Math.round((h.n + this.store.getAttackBonus()) * buffMult);
      let hitOnce = false;
      for (const o of this.wolves) {
        const dx = o.m.position.x - x;
        const dz = o.m.position.z - z;
        const d = Math.hypot(dx, dz);
        let a = Math.atan2(dx, dz) - this.facing;
        a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
        if (d < h.r && (d < 0.9 || a < h.arc)) {
          damageWolf(o, dmg, {
            healOnHit: h.healOnHit,
            isBasic: h.isBasic && !hitOnce,
            stunMs: h.stunMs,
            slowMs: h.slowMs,
            vfxColor: h.vfxColor,
            knockback: h.knockback,
            heavy: Boolean(h.vfxShake && h.vfxShake >= 3.0),
          });
          hitOnce = true;
        }
      }
    };

    const wp = water.geometry.attributes.position;

    // Main Render Loop
    this.renderer.setAnimationLoop((t) => {
      if (this.disposed) return;
      const dt = Math.min(50, this.lastFrame ? t - this.lastFrame : 16);
      this.lastFrame = t;
      this.clock += dt;

      let walking = false;
      if (this.busy > 0) this.busy -= dt;

      // Resource regen (Mana) or out-of-combat decay (Aura after 10s)
      const resKind = this.store.getResourceKind();
      const maxRes = this.store.getMaxResource();
      if (resKind === 'mana') {
        this.resource = Math.min(maxRes, this.resource + (dt / 1000) * 5.5);
      } else if (this.clock - this.lastCombatAt > 10000 && this.resource > 0) {
        this.resource = Math.max(0, this.resource - (dt / 1000) * 4.5);
      }

      // Cooldowns
      (Object.keys(this.skillCooldowns) as ActiveSkillId[]).forEach((k) => {
        const val = this.skillCooldowns[k] || 0;
        if (val > 0) {
          this.skillCooldowns[k] = Math.max(0, val - dt);
        }
      });

      // Combined Analog Joystick & Keyboard (WASD / Arrows) movement with smooth sliding
      if (!this.currentModal && !this.dead) {
        let kx = this.joyX + this.joyY;
        let kz = -this.joyX + this.joyY;
        let joyMag = Math.hypot(this.joyX, this.joyY);

        let keyX = 0;
        let keyZ = 0;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) {
          keyX -= 1;
          keyZ -= 1;
        }
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
          keyX += 1;
          keyZ += 1;
        }
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
          keyX -= 1;
          keyZ += 1;
        }
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
          keyX += 1;
          keyZ -= 1;
        }
        if (keyX !== 0 || keyZ !== 0) {
          const kl = Math.hypot(keyX, keyZ);
          kx = keyX / kl;
          kz = keyZ / kl;
          joyMag = 1;
        } else if (joyMag > 0.08) {
          const kl = Math.hypot(kx, kz) || 1;
          kx /= kl;
          kz /= kl;
        } else {
          kx = 0;
          kz = 0;
          joyMag = 0;
        }

        if (joyMag > 0.08) {
          this.goal = null;
          this.job = null;
          this.autoMode = false;
          this.marker.visible = false;
          if (this.busy <= 0) {
            const crouchMult = this.crouching ? 0.45 : 1;
            const step =
              dt *
              0.0055 *
              this.store.getSpeedMultiplier() *
              crouchMult *
              Math.min(1, joyMag);
            const dxStep = kx * step;
            const dzStep = kz * step;
            this.facing = Math.atan2(kx, kz);

            const isWalkable = (x: number, z: number) =>
              this.indoors
                ? Math.abs(x - ROOM.x) < 4.7 && Math.abs(z - ROOM.z) < 3.75
                : this.insideIsland(x, z, 0.8);

            const resolveSolids = (x: number, z: number): [number, number] => {
              let rx = x;
              let rz = z;
              for (let pass = 0; pass < 2; pass++) {
                for (const s of this.solids) {
                  if (s.down) continue;
                  const ox = rx - s.x;
                  const oz = rz - s.z;
                  const o = Math.hypot(ox, oz);
                  const min = s.r + 0.4;
                  if (o < min && o > 0.001) {
                    rx = s.x + (ox / o) * min;
                    rz = s.z + (oz / o) * min;
                  }
                }
              }
              return [rx, rz];
            };

            const prevX = hero.position.x;
            const prevZ = hero.position.z;
            const [candX, candZ] = resolveSolids(prevX + dxStep, prevZ + dzStep);
            if (isWalkable(candX, candZ)) {
              hero.position.x = candX;
              hero.position.z = candZ;
            } else {
              const [slideXx, slideXz] = resolveSolids(prevX + dxStep, prevZ);
              const [slideZx, slideZz] = resolveSolids(prevX, prevZ + dzStep);
              if (isWalkable(slideXx, slideXz)) {
                hero.position.x = slideXx;
                hero.position.z = slideXz;
              } else if (isWalkable(slideZx, slideZz)) {
                hero.position.x = slideZx;
                hero.position.z = slideZz;
              }
            }
            const moved = Math.hypot(
              hero.position.x - prevX,
              hero.position.z - prevZ
            );
            walking = moved > dt * 0.0005;
          }
        }
      }

      // LDOE AUTO mode: engage nearby aggressive wolf or gather nearest resource
      if (
        this.autoMode &&
        !this.currentModal &&
        !this.dead &&
        !this.indoors &&
        !this.job &&
        !this.goal &&
        this.busy <= 0
      ) {
        const threat = this.wolves.find(
          (w) =>
            !w.dead &&
            w.angry &&
            Math.hypot(w.m.position.x - hero.position.x, w.m.position.z - hero.position.z) < 7
        );
        if (threat) {
          this.job = threat;
          this.goal = { x: threat.m.position.x, z: threat.m.position.z };
        } else {
          let best: TreeObj | NodeObj | null = null;
          let bd = 28;
          for (const tr of this.trees) {
            if (tr.down || !this.canChopTree(tr.type)) continue;
            const d = Math.hypot(tr.x - hero.position.x, tr.z - hero.position.z);
            if (d < bd) {
              bd = d;
              best = tr;
            }
          }
          for (const nd of this.nodes) {
            if (nd.down) continue;
            const d = Math.hypot(nd.x - hero.position.x, nd.z - hero.position.z);
            if (d < bd) {
              bd = d;
              best = nd;
            }
          }
          if (best) {
            this.job = best;
            this.goal = { x: best.x, z: best.z };
            this.marker.position.set(best.x, 0.05, best.z);
            this.marker.visible = true;
          } else {
            this.autoMode = false;
            this.hintText = 'لا توجد موارد قريبة للجمع التلقائي';
          }
        }
      }

      const foe =
        this.job && 'home' in this.job ? (this.job as WolfEntity) : null;
      if (foe && this.goal) {
        this.goal.x = foe.m.position.x;
        this.goal.z = foe.m.position.z;
        this.marker.position.set(this.goal.x, 0.05, this.goal.z);
      }

      if (this.goal && this.busy <= 0 && !this.dead) {
        const dx = this.goal.x - hero.position.x;
        const dz = this.goal.z - hero.position.z;
        const d = Math.hypot(dx, dz);
        const useJob =
          this.job && 'use' in this.job ? this.job.use : null;
        const treeOrNode =
          this.job && !foe && !useJob ? (this.job as TreeObj | NodeObj) : null;
        const activeWeapon = WEAPONS[this.store.state.weaponType] || WEAPONS.sword;
        const reach = foe
          ? Math.max(1.8, activeWeapon.range - 0.4)
          : useJob
          ? useJob.reach
          : treeOrNode
          ? 'kind' in treeOrNode
            ? treeOrNode.kind === 'herb'
              ? 0.9
              : treeOrNode.r + 0.75
            : 1.45
          : 0.15;

        if (d > 0.01) this.facing = Math.atan2(dx, dz);
        if (d > reach) {
          const step = Math.min(
            d - reach + 0.01,
            dt * 0.0055 * this.store.getSpeedMultiplier()
          );
          let x = hero.position.x + (dx / d) * step;
          let z = hero.position.z + (dz / d) * step;
          for (const s of this.solids) {
            if (s.down) continue;
            const ox = x - s.x;
            const oz = z - s.z;
            const o = Math.hypot(ox, oz);
            const min = s.r + 0.4;
            if (o < min && o > 0.001) {
              x = s.x + (ox / o) * min;
              z = s.z + (oz / o) * min;
            }
          }
          if (
            this.indoors
              ? Math.abs(x - ROOM.x) < 4.7 && Math.abs(z - ROOM.z) < 3.75
              : this.insideIsland(x, z, 0.8)
          ) {
            const moved = Math.hypot(
              x - hero.position.x,
              z - hero.position.z
            );
            hero.position.x = x;
            hero.position.z = z;
            walking = moved > dt * 0.001;
            if (moved < step * 0.3 && !this.held) {
              this.goal = null;
              this.marker.visible = false;
            }
          } else {
            this.goal = null;
            this.marker.visible = false;
          }
        } else if (foe) {
          this.triggerBasicAttack(foe);
        } else if (useJob) {
          this.job = null;
          this.goal = null;
          this.marker.visible = false;
          useJob.act();
        } else if (treeOrNode) {
          if (treeOrNode.down) {
            this.job = null;
            this.goal = null;
            this.marker.visible = false;
          } else if (
            !('kind' in treeOrNode) &&
            !this.canChopTree(treeOrNode.type)
          ) {
            this.job = null;
            this.goal = null;
            this.marker.visible = false;
            this.hintText = this.treeLockMessage(treeOrNode.type);
            this.emitHud();
          } else {
            const act =
              'kind' in treeOrNode
                ? treeOrNode.kind === 'ore'
                  ? 'mine'
                  : 'pick'
                : 'chop';
            const time = { chop: 720, mine: 820, pick: 920 }[act];
            hero.userData.cancel();
            hero.userData.attack(act);
            this.casting = null;
            this.busy = time;
            this.hitAt = this.clock + time * (act === 'pick' ? 0.65 : 0.55);
            treeOrNode.pending = true;
          }
        } else {
          this.goal = null;
          this.marker.visible = false;
        }
      }

      // Gather hit resolution
      const activeGather =
        this.job && !('home' in this.job) && !('use' in this.job)
          ? (this.job as TreeObj | NodeObj)
          : null;
      if (activeGather && activeGather.pending && this.clock >= this.hitAt) {
        activeGather.pending = false;
        activeGather.hp--;
        activeGather.shake = 250;
        playSfx('gather', this.store.state.settings?.soundEnabled ?? true);
        const kindKey =
          'kind' in activeGather ? activeGather.kind : 'tree';
        const mat = chipMats[kindKey];
        for (let i = 0; i < 7; i++) {
          const m = new THREE.Mesh(chipGeo, mat);
          m.position.set(
            activeGather.x,
            kindKey === 'herb' ? 0.4 : 1,
            activeGather.z
          );
          scene.add(m);
          this.chips.push({
            id: makeId('chip'),
            m,
            v: new THREE.Vector3(
              rand() - 0.5,
              rand(),
              rand() - 0.5
            ).multiplyScalar(0.008),
            life: 600,
          });
        }
        if (activeGather.hp <= 0) {
          activeGather.down = 1;
          if (!('kind' in activeGather)) {
            const def = TREE_TYPES[activeGather.type];
            const bonus = this.store.getCraftBonusYield('woodcutting');
            const n =
              def.minYield +
              ((rand() * (def.maxYield - def.minYield + 1)) | 0) +
              bonus;
            this.store.gainItem(def.woodItem, n);
            this.store.recordEvent('gather', def.woodItem, n);
            const lvlMsg = this.store.gainCraftXp('woodcutting', def.xp);
            const lang = this.store.state.settings?.language;
            const treeName = lang === 'en' ? def.nameEn : def.nameAr;
            const woodName = tItem(lang, def.woodItem);
            this.hintText = lvlMsg
              ? `+${n} ${woodName} (${treeName}) · ${lvlMsg}`
              : `+${n} ${woodName} (${treeName})`;
          } else {
            const craftKey =
              activeGather.res === 'herb' ? 'herbalism' : 'mining';
            const bonus = this.store.getCraftBonusYield(craftKey);
            const n =
              (activeGather.res === 'herb'
                ? 1 + ((rand() * 2) | 0)
                : 2 + ((rand() * 3) | 0)) + bonus;
            this.store.gainItem(activeGather.res as ItemId, n);
            this.store.recordEvent('gather', activeGather.res, n);
            const lvlMsg = this.store.gainCraftXp(
              craftKey,
              activeGather.res === 'herb' ? 14 : 16
            );
            this.hintText = lvlMsg
              ? `+${n} ${ITEMS[activeGather.res]} · ${lvlMsg}`
              : `+${n} ${ITEMS[activeGather.res]}`;
            this.job = null;
            this.goal = null;
            this.marker.visible = false;
          }
          this.emitHud();
        }
      }

      // Farm & well frame
      wind.value = t * 0.0018;
      {
        const now = Date.now();
        const sec = Math.max(0, (now - this.wallTime) / 1000);
        this.wallTime = now;
        this.store.advanceFarmTime(sec * (this.fastMode ? 20 : 1));
        this.store.state.t = now;
        this.saveTimer += dt;
        if (this.saveTimer > 3000) {
          this.saveTimer = 0;
          this.store.save();
        }

        const level = 0.14 + (this.store.state.well / 30) * 0.74;
        this.wellDrawnLevel +=
          (level - this.wellDrawnLevel) * Math.min(1, dt * 0.004);
        this.wellSplash = Math.max(0, this.wellSplash - dt);
        ripple.position.y = this.wellDrawnLevel;
        const rp = ripple.geometry.attributes.position;
        const amp = 0.022 + (this.wellSplash / 1600) * 0.075;
        for (let i = 0; i < rp.count; i++) {
          const x = rp.getX(i);
          const z = rp.getZ(i);
          const d = Math.hypot(x, z);
          rp.setY(
            i,
            (Math.sin(d * 11 - t * 0.006) + Math.sin(x * 6 + t * 0.003) * 0.6) *
              amp *
              Math.max(0, 1 - d * 0.8)
          );
        }
        rp.needsUpdate = true;
        ripple.geometry.computeVertexNormals();
        const u = (t * 0.0006) % 1;
        ring.position.set(WELL.x, this.wellDrawnLevel + 0.035, WELL.z);
        ring.scale.setScalar(0.15 + u * 0.9);
        (ring.material as THREE.MeshBasicMaterial).opacity =
          this.store.state.well >= 1 ? 0.55 * (1 - u) : 0;

        this.wellDraw = Math.max(0, this.wellDraw - dt);
        const k = this.wellDraw > 0 ? Math.sin((1 - this.wellDraw / 1400) * Math.PI) : 0;
        bucket.position.y = 2.05 + (this.wellDrawnLevel - 2.05) * k;
        const len = Math.max(0.05, 2.55 - bucket.position.y - 0.19);
        rope.scale.y = len;
        rope.position.set(WELL.x, 2.55 - len / 2, WELL.z);

        for (const p of plots) {
          const s = this.store.state.plots[p.i];
          const locked = p.i >= this.store.state.open;
          const full = isRipe(s);
          const f = s.c ? s.g / (CROPS[s.c].min * 60) : 0;
          const mat = locked ? soilLocked : s.c && s.w ? soilWet : soilDry;
          if (p.soil.material !== mat) {
            p.soil.material = mat;
            p.soil.children.forEach((c) => {
              (c as THREE.Mesh).material = mat;
            });
          }
          p.soil.children.forEach((c) => {
            c.visible = !locked;
          });
          p.plants.forEach((m, n) => {
            m.visible = Boolean(s.c);
            if (!s.c) return;
            const big = f >= 0.55;
            m.geometry = big ? ripe[s.c] : young[s.c];
            m.scale.setScalar(
              full ? 1.05 : big ? 0.6 + (f - 0.55) * 0.6 : 0.45 + f * 0.9
            );
            m.rotation.z = Math.sin(t * 0.0018 + p.x + n) * 0.05;
          });
          p.mark.visible = !locked && Boolean(s.c) && (full || !s.w);
          p.mark.material = full ? ripeMark : dropMark;
          p.mark.position.set(p.x, 1.5 + Math.sin(t * 0.004 + p.i) * 0.12, p.z);
          p.mark.rotation.y = t * 0.003;
        }
        ovenLight.intensity = 1.4 + Math.sin(t * 0.017) * 0.3;

        this.currentUsable = null;
        let best = 1e9;
        for (const uItem of this.uses) {
          if (uItem.indoor !== this.indoors) continue;
          const d = Math.hypot(
            uItem.x - hero.position.x,
            uItem.z - hero.position.z
          );
          if (d <= uItem.reach + 0.15 && d < best) {
            best = d;
            this.currentUsable = uItem;
          }
        }
        if (this.store.state.buff && this.store.state.buff < now) {
          this.store.state.buff = 0;
          this.hp = Math.min(this.hp, this.store.getMaxHp());
        }
      }

      // Nodes regrowth
      for (const n of this.nodes) {
        if (n.down) {
          n.down += dt;
          if (n.kind === 'ore') {
            n.m.scale.set(n.s * 0.7, n.s * 0.18, n.s * 0.7);
          } else {
            n.m.visible = false;
          }
          if (
            n.down > 35000 &&
            Math.hypot(n.x - hero.position.x, n.z - hero.position.z) > 3
          ) {
            n.down = 0;
            n.hp = n.kind === 'ore' ? 4 : 1;
            n.m.visible = true;
            n.m.scale.setScalar(n.s);
          }
        } else if (n.shake > 0) {
          n.shake -= dt;
          n.m.position.x =
            n.x + Math.sin(n.shake * 0.09) * 0.06 * Math.max(0, n.shake / 250);
        }
      }

      // Pending hero strikes
      for (let i = this.hits.length - 1; i >= 0; i--) {
        if (this.clock >= this.hits[i].at) {
          const h = this.hits.splice(i, 1)[0];
          if (!this.dead) strike(h);
        }
      }

      // Projectiles update
      const atkMult =
        this.bloodRageUntil > this.clock
          ? 1.35
          : this.warcryUntil > this.clock
          ? 1.25
          : 1;
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.mesh.position.set(p.x, 1.15, p.z);
        if (p.kind === 'fireball' || p.kind === 'arcane_bolt' || p.kind === 'staff_bolt') {
          p.mesh.rotation.x += dt * 0.01;
          p.mesh.rotation.y += dt * 0.012;
        }
        p.trailTimer = (p.trailTimer || 0) + dt;
        if (p.trailTimer >= 36) {
          p.trailTimer = 0;
          const trailCol =
            p.kind === 'fireball'
              ? 0xff7c29
              : p.kind === 'pierce_arrow'
              ? 0xffd45e
              : p.kind === 'slow_arrow'
              ? 0x63cf77
              : p.kind === 'bone_spear'
              ? 0x9cf0d1
              : p.kind === 'throwing_dagger'
              ? 0xb788ff
              : p.kind === 'arcane_bolt' || p.kind === 'staff_bolt'
              ? 0x56ccf2
              : 0xffe8c2;
          this.vfx.spawnProjectileTrail(
            p.x,
            1.15,
            p.z,
            trailCol,
            p.kind === 'fireball' ? 1.15 : 0.72
          );
        }

        let remove = p.life <= 0;
        for (const o of this.wolves) {
          if (o.dead || p.hitWolves.has(o)) continue;
          if (Math.hypot(o.m.position.x - p.x, o.m.position.z - p.z) < p.radius + 0.45) {
            p.hitWolves.add(o);
            const finalDmg = Math.round((p.dmg + this.store.getAttackBonus()) * atkMult);
            if (p.aoeRadius > 0) {
              const aoeColor = p.kind === 'fireball' ? 0xff6a1f : 0x43b9f5;
              for (const nearW of this.wolves) {
                if (
                  !nearW.dead &&
                  Math.hypot(nearW.m.position.x - p.x, nearW.m.position.z - p.z) <=
                    p.aoeRadius
                ) {
                  damageWolf(nearW, finalDmg, {
                    slowMs: p.slowMs,
                    vfxColor: aoeColor,
                    heavy: true,
                    knockback: 0.45,
                  });
                }
              }
              this.vfx.spawnShockwave(p.x, p.z, aoeColor, {
                y: 0.25,
                startScale: 0.4,
                endScale: p.aoeRadius * 1.15,
                duration: 380,
                opacity: 0.95,
                thin: true,
              });
              this.vfx.spawnSparks(p.x, 1.0, p.z, aoeColor, 14, {
                speed: 0.011,
                upBias: 0.006,
                scale: 1.3,
              });
              this.impactShake = Math.max(this.impactShake, 3.8);
              remove = true;
              break;
            } else {
              const hitCol =
                p.kind === 'pierce_arrow'
                  ? 0xffd45e
                  : p.kind === 'slow_arrow'
                  ? 0x63cf77
                  : p.kind === 'bone_spear'
                  ? 0x9cf0d1
                  : p.kind === 'throwing_dagger'
                  ? 0xb788ff
                  : p.kind === 'staff_bolt'
                  ? 0x43b9f5
                  : 0xffe4b8;
              damageWolf(o, finalDmg, {
                isBasic: p.isBasic,
                slowMs: p.slowMs,
                vfxColor: hitCol,
                heavy: p.pierce,
                knockback: p.pierce ? 0.4 : 0.22,
              });
              if (!p.pierce) {
                remove = true;
                break;
              }
            }
          }
        }
        if (remove) {
          scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
      }

      // Sky Strikes (Meteor / Arrow Rain)
      for (let i = this.skyStrikes.length - 1; i >= 0; i--) {
        const s = this.skyStrikes[i];
        s.delay -= dt;
        const frac = Math.max(0, s.delay / Math.max(1, s.totalDelay));
        s.mesh.position.y = 0.5 + frac * 13.5;
        s.ring.scale.setScalar(0.6 + (1 - frac) * 0.4);
        if (s.delay <= 0) {
          const isMeteor = s.radius > 3;
          const skyCol = isMeteor ? 0xff6a1f : 0x63cf77;
          const finalDmg = Math.round((s.dmg + this.store.getAttackBonus()) * atkMult);
          for (const o of this.wolves) {
            if (
              !o.dead &&
              Math.hypot(o.m.position.x - s.tx, o.m.position.z - s.tz) <= s.radius
            ) {
              damageWolf(o, finalDmg, {
                healOnHit: s.healOnHit,
                vfxColor: skyCol,
                heavy: true,
                knockback: isMeteor ? 0.9 : 0.45,
              });
            }
          }
          this.vfx.spawnShockwave(s.tx, s.tz, skyCol, {
            y: 0.22,
            startScale: 0.4,
            endScale: s.radius * 1.2,
            duration: isMeteor ? 560 : 380,
            opacity: 0.95,
            thin: true,
          });
          if (isMeteor) {
            this.vfx.spawnAuraPillar(s.tx, s.tz, 0xff5a14, {
              scale: 1.0,
              endScale: 2.6,
              duration: 540,
              opacity: 0.72,
            });
          }
          this.vfx.spawnSparks(s.tx, 0.8, s.tz, skyCol, isMeteor ? 20 : 10, {
            speed: isMeteor ? 0.014 : 0.009,
            upBias: isMeteor ? 0.009 : 0.005,
            scale: isMeteor ? 1.55 : 1.05,
            duration: isMeteor ? 560 : 380,
          });
          this.impactShake = Math.max(this.impactShake, isMeteor ? 8.5 : 3.2);
          scene.remove(s.mesh);
          scene.remove(s.ring);
          this.skyStrikes.splice(i, 1);
        }
      }

      // Hunter Traps
      for (let i = this.traps.length - 1; i >= 0; i--) {
        const tr = this.traps[i];
        tr.life -= dt;
        let triggered = tr.life <= 0;
        for (const o of this.wolves) {
          if (!o.dead && Math.hypot(o.m.position.x - tr.x, o.m.position.z - tr.z) < 1.3) {
            const finalDmg = Math.round((tr.dmg + this.store.getAttackBonus()) * atkMult);
            damageWolf(o, finalDmg, {
              stunMs: 2800,
              vfxColor: 0x63cf77,
              heavy: true,
              knockback: 0.1,
            });
            this.vfx.spawnShockwave(tr.x, tr.z, 0x63cf77, {
              y: 0.2,
              startScale: 0.4,
              endScale: 2.3,
              duration: 380,
              opacity: 0.92,
              thin: true,
            });
            this.vfx.spawnSparks(tr.x, 0.5, tr.z, 0xffd45e, 10, {
              spike: true,
              upBias: 0.008,
            });
            triggered = true;
            break;
          }
        }
        if (triggered) {
          scene.remove(tr.mesh);
          this.traps.splice(i, 1);
        }
      }

      // Summoned Allies (Necromancer Skeletons / Hunter Spirit Wolf)
      for (let i = this.summons.length - 1; i >= 0; i--) {
        const sum = this.summons[i];
        sum.life -= dt;
        sum.cool -= dt;
        if (sum.life <= 0 || this.indoors) {
          scene.remove(sum.rig);
          this.summons.splice(i, 1);
          continue;
        }
        let targetWolf: WolfEntity | null = null;
        let bestD = 12;
        for (const o of this.wolves) {
          if (o.dead) continue;
          const dw = o.m.position.distanceTo(sum.rig.position);
          if (dw < bestD) {
            bestD = dw;
            targetWolf = o;
          }
        }
        let walkingAlly = false;
        let attackingAlly = false;
        const pos = sum.rig.position;
        if (targetWolf) {
          const dx = targetWolf.m.position.x - pos.x;
          const dz = targetWolf.m.position.z - pos.z;
          const dist = Math.hypot(dx, dz);
          sum.rig.rotation.y = Math.atan2(dx, dz);
          if (dist > 1.35) {
            const sp = (sum.kind === 'wolf' ? 0.0052 : 0.004) * dt;
            pos.x += (dx / dist) * sp;
            pos.z += (dz / dist) * sp;
            walkingAlly = true;
          } else if (sum.cool <= 0) {
            attackingAlly = true;
            sum.cool = sum.kind === 'wolf' ? 1100 : 1400;
            damageWolf(
              targetWolf,
              sum.dmg + Math.floor(this.store.getAttackBonus() * 0.4),
              {
                vfxColor: sum.kind === 'wolf' ? 0x63cf77 : 0x3ce0a3,
                knockback: 0.2,
              }
            );
          }
        } else {
          const angle = i * 2.1 + 1.2;
          const followX = hero.position.x + Math.sin(angle) * 1.9;
          const followZ = hero.position.z + Math.cos(angle) * 1.9;
          const dx = followX - pos.x;
          const dz = followZ - pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.6) {
            sum.rig.rotation.y = Math.atan2(dx, dz);
            const sp = 0.0046 * dt;
            pos.x += (dx / dist) * Math.min(sp, dist);
            pos.z += (dz / dist) * Math.min(sp, dist);
            walkingAlly = true;
          }
        }
        sum.rig.userData.update(t, walkingAlly, attackingAlly);
      }

      // Enemies AI (Shadow Wolves, Goblins, Volcanic Golems, Elder Boss Golem, Plains Stags)
      const safe = this.isSand(hero.position.x, hero.position.z);
      const isStealthed = this.clock < this.stealthUntil;
      const curLang = this.store.state.settings?.language;
      for (const o of this.wolves) {
        const stat = ENEMY_STATS[o.kind];
        const w = o.m.position;
        if (o.dead) {
          o.dead += dt;
          o.m.rotation.z = Math.min(1, o.dead / 500) * 1.5;
          if (o.dead > 2500) o.m.visible = false;
          o.plate.sprite.visible = false;
          if (
            o.dead > stat.respawnMs &&
            Math.hypot(o.home.x - hero.position.x, o.home.z - hero.position.z) > 9
          ) {
            o.dead = 0;
            o.hp = o.maxHp;
            o.bossPhase = 2;
            o.angry = false;
            o.slowUntil = 0;
            o.stunUntil = 0;
            o.m.visible = true;
            o.m.rotation.z = 0;
            w.set(o.home.x, 0, o.home.z);
          }
          o.mats.forEach((m) => m.emissive.setHex(0));
          continue;
        }

        const dx = hero.position.x - w.x;
        const dz = hero.position.z - w.z;
        const d = Math.hypot(dx, dz);
        const leash = Math.hypot(w.x - o.home.x, w.z - o.home.z);
        const detectRadius = this.crouching
          ? stat.aggroRadius * 0.2
          : stat.aggroRadius;
        if (!stat.passive && !this.dead && !safe && !isStealthed && d < detectRadius) {
          o.angry = true;
        }
        if (this.dead || safe || isStealthed || leash > 15 || d > 13) {
          o.angry = false;
        }
        o.cool -= dt;
        o.wait -= dt;

        let to: { x: number; z: number } | null = null;
        let speed = 0;
        let run = false;
        const stunned = this.clock < o.stunUntil;
        const slowed = this.clock < o.slowUntil;

        if (stunned) {
          o.hitIn = -1;
        } else if (o.hitIn > 0) {
          o.hitIn -= dt;
          if (o.hitIn <= 0 && d < stat.reach + 0.7 && !this.dead) {
            const shielded = this.clock < this.shieldUntil;
            const shieldMult = shielded ? 1 - this.shieldReduction : 1;
            const defMult = 1 - this.store.getDamageReduction();
            const taken = Math.max(1, Math.round(o.dmg * shieldMult * defMult));
            this.hp -= taken;
            this.hurt = 350;
            this.lastCombatAt = this.clock;
            playSfx('hurt', this.store.state.settings?.soundEnabled ?? true);
            if (o.kind === 'golem' || o.kind === 'boss_golem') {
              this.vfx.spawnShockwave(w.x, w.z, 0xff6a1f, {
                y: 0.16,
                startScale: 0.4,
                endScale: o.kind === 'boss_golem' ? 3.5 : 2.5,
                duration: 380,
                opacity: 0.88,
                thin: true,
              });
              this.impactShake = Math.max(
                this.impactShake,
                o.kind === 'boss_golem' ? 5.5 : 4.2
              );
            }
            if (shielded) {
              this.vfx.spawnShockwave(hero.position.x, hero.position.z, 0x56ccf2, {
                y: 0.9,
                startScale: 0.45,
                endScale: 1.7,
                duration: 280,
                opacity: 0.9,
                thin: true,
              });
              this.vfx.spawnFloatingTextAt(
                hero.position.x,
                2.5,
                hero.position.z,
                `${tr(curLang, 'صد', 'Block')} -${taken}`,
                '#6bd6ff',
                0.95
              );
              this.impactShake = Math.max(this.impactShake, 1.5);
            } else {
              this.vfx.spawnHitImpact(hero.position.x, hero.position.z, 0xff4238, {});
              this.vfx.spawnFloatingTextAt(
                hero.position.x,
                2.5,
                hero.position.z,
                `-${taken}`,
                '#ff5a4f',
                1.05
              );
              this.impactShake = Math.max(this.impactShake, 3.2);
            }
          }
        } else if (stat.passive && (o.angry || (!this.crouching && !isStealthed && d < 3.0))) {
          const fd = d || 1;
          to = {
            x: w.x - (dx / fd) * 6,
            z: w.z - (dz / fd) * 6,
          };
          speed = slowed ? stat.speed * 0.55 : stat.speed;
          run = !slowed;
        } else if (o.angry) {
          o.lastCombatAt = this.clock;
          if (d > stat.reach) {
            to = hero.position;
            speed = slowed ? stat.speed * 0.5 : stat.speed;
            run = !slowed;
          } else if (o.cool <= 0) {
            const leap = rand() < 0.35;
            o.m.userData.attack(leap ? 'pounce' : 'bite');
            o.hitIn = leap ? 700 : 380;
            o.dmg = leap ? o.heavyDmg : o.baseDmg;
            o.cool = leap ? 2400 : 1650;
          }
          o.m.rotation.y = Math.atan2(dx, dz);
        } else {
          if (o.hp < o.maxHp && this.clock - o.lastCombatAt >= 6000) {
            o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.02 * (dt / 1000));
            if (o.kind === 'boss_golem') {
              o.bossPhase =
                o.hp > (o.maxHp * 2) / 3 ? 2 : o.hp > o.maxHp / 3 ? 1 : 0;
            }
          }
          if (leash > 3.5) {
            to = o.home;
            speed = 0.0022;
          } else if (o.wait <= 0) {
            o.wander = {
              x: o.home.x + (rand() - 0.5) * 5,
              z: o.home.z + (rand() - 0.5) * 5,
            };
            o.wait = 3000 + rand() * 4000;
          }
          if (!to && o.wander) {
            to = o.wander;
            speed = 0.0013;
          }
        }

        let wolfWalk = false;
        if (to && !stunned) {
          const mx = to.x - w.x;
          const mz = to.z - w.z;
          const md = Math.hypot(mx, mz);
          if (md > 0.2) {
            let x = w.x + (mx / md) * speed * dt;
            let z = w.z + (mz / md) * speed * dt;
            for (const q of this.solids) {
              if (q.down) continue;
              const ox = x - q.x;
              const oz = z - q.z;
              const l = Math.hypot(ox, oz);
              const min = q.r + 0.45;
              if (l < min && l > 0.001) {
                x = q.x + (ox / l) * min;
                z = q.z + (oz / l) * min;
              }
            }
            if (this.insideIsland(x, z, 1) && !this.isSand(x, z)) {
              w.x = x;
              w.z = z;
              wolfWalk = !run;
            } else {
              run = false;
            }
            o.m.rotation.y = Math.atan2(mx, mz);
          } else {
            o.wander = null;
          }
        }
        o.m.userData.update(t, wolfWalk, false, run && Boolean(to));
        o.flash -= dt;
        o.mats.forEach((m) =>
          m.emissive.setHex(
            o.flash > 0 ? 0x882018 : stunned ? 0x6b5610 : slowed ? 0x164258 : 0
          )
        );
        const showPlate = !this.indoors && (d < 18 || o.hp < o.maxHp);
        o.plate.sprite.visible = showPlate;
        if (showPlate) {
          o.plate.sprite.position.set(w.x, stat.barY, w.z);
          o.plate.update({
            level: o.level,
            name: tr(curLang, stat.name, stat.nameEn),
            hp: o.hp,
            maxHp: o.maxHp,
            isBoss: Boolean(stat.isBoss),
            isPassive: Boolean(stat.passive),
          });
        }
      }

      // Hero MOBA Nameplate update
      if (!this.dead) {
        const clsDef = this.store.getClassDef();
        const heroName = clsDef
          ? tClass(curLang, clsDef.id).name
          : tr(curLang, 'مغامر', 'Adventurer');
        this.heroPlate.sprite.visible = true;
        this.heroPlate.sprite.position.set(hero.position.x, 2.55, hero.position.z);
        this.heroPlate.update({
          level: this.store.state.playerLevel,
          name: heroName,
          hp: this.hp,
          maxHp: this.store.getMaxHp(),
          isHero: true,
          resource: this.resource,
          maxResource: this.store.getMaxResource(),
          isMana: this.store.getResourceKind() === 'mana',
        });
      } else {
        this.heroPlate.sprite.visible = false;
      }

      // Volcano Lava Hazard Damage (near lava pools or volcano crater rim)
      if (!this.indoors && !this.dead) {
        const nearCrater =
          Math.hypot(hero.position.x - VOLCANO.x, hero.position.z - VOLCANO.z) < 14.8;
        const nearPool = this.lavaPools.some(
          (p) => Math.hypot(hero.position.x - p.x, hero.position.z - p.z) < p.r + 0.55
        );
        if (nearCrater || nearPool) {
          this.lavaBurnTimer += dt;
          if (this.lavaBurnTimer >= 750) {
            this.lavaBurnTimer = 0;
            const shielded = this.clock < this.shieldUntil;
            const shieldMult = shielded ? 1 - this.shieldReduction : 1;
            const defMult = 1 - this.store.getDamageReduction() * 0.5;
            const burnDmg = Math.max(2, Math.round(12 * shieldMult * defMult));
            this.hp -= burnDmg;
            this.hurt = 280;
            this.lastCombatAt = this.clock;
            this.vfx.spawnSparks(hero.position.x, 0.4, hero.position.z, 0xff6a1f, 7, {
              upBias: 0.007,
              scale: 0.9,
              duration: 340,
            });
            this.vfx.spawnFloatingTextAt(
              hero.position.x,
              2.4,
              hero.position.z,
              `-${burnDmg} ${tr(this.store.state.settings?.language, 'حمم!', 'Lava!')}`,
              '#ff7a29',
              1.0
            );
            this.hintText = tr(
              this.store.state.settings?.language,
              'احذر! الحمم البركانية تحرقك!',
              'Warning! Volcanic lava is burning you!'
            );
          }
        } else {
          this.lavaBurnTimer = 0;
        }
      }

      // NPCs update & Quest indicators
      for (const npc of this.npcs) {
        npc.rig.userData.setIndicator(this.store.getNpcIndicator(npc.id));
        npc.rig.userData.update(t);
      }

      // Hero Health & Respawn
      this.hurt = Math.max(0, this.hurt - dt);
      if (!this.dead && this.hp <= 0) {
        this.dead = 1;
        this.hp = 0;
        this.goal = null;
        this.job = null;
        this.hits.length = 0;
        this.marker.visible = false;
        this.hintText = tr(
          this.store.state.settings?.language,
          'سقطت. ستعود إلى البيت',
          'You fell. You will return to the house.'
        );
        this.emitHud();
      }
      if (this.dead) {
        this.dead += dt;
        hero.rotation.x = -Math.min(1, this.dead / 600) * 1.45;
        if (this.dead > 3000) {
          this.dead = 0;
          this.hp = this.store.getMaxHp();
          this.resource =
            this.store.getResourceKind() === 'mana'
              ? this.store.getMaxResource()
              : 0;
          this.indoors = true;
          (scene.background as THREE.Color).setHex(0x17120f);
          hero.rotation.x = 0;
          // Respawn beside the bed, with clear space from the bed's blockers.
          hero.position.set(ROOM.x - 2.1, 0, ROOM.z + 1.4);
          this.facing = Math.PI / 2;
          this.snapCam = true;
          this.emitHud();
        }
      } else {
        const maxHp = this.store.getMaxHp();
        if (this.hp < maxHp && this.clock - this.lastCombatAt >= 6000) {
          this.hp = Math.min(maxHp, this.hp + maxHp * 0.02 * (dt / 1000));
        }
      }

      hero.userData.setVisualBuffs({
        shielded: this.clock < this.shieldUntil,
        stealthed: this.clock < this.stealthUntil,
      });

      let turn = this.facing - hero.rotation.y;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      hero.rotation.y += turn * Math.min(1, dt * 0.015);
      hero.userData.update(t, walking, this.crouching);

      // Trees animation & occlusion transparency
      for (const tr of this.trees) {
        if (tr.down) {
          tr.down += dt;
          const fall = Math.min(1, tr.down / 900);
          tr.m.rotation.z = fall * fall * 1.5;
          tr.stump.visible = true;
          tr.m.visible = tr.down < 2200;
          if (
            tr.down > 25000 &&
            Math.hypot(tr.x - hero.position.x, tr.z - hero.position.z) > 2
          ) {
            tr.down = 0;
            tr.hp = TREE_TYPES[tr.type].hp;
            tr.m.visible = true;
            tr.m.rotation.z = 0;
            tr.stump.visible = false;
          }
        } else if (tr.shake > 0) {
          tr.shake -= dt;
          tr.m.rotation.z =
            Math.sin(tr.shake * 0.05) * 0.06 * Math.max(0, tr.shake / 250);
        }
        if (!tr.down && tr.shake <= 0) {
          tr.m.rotation.z = Math.sin(t * 0.0013 + tr.x * 0.8 + tr.z) * 0.014;
        }
        const ax = tr.x - hero.position.x;
        const az = tr.z - hero.position.z;
        const front = (ax + az) / 1.414;
        const side = Math.abs(ax - az) / 1.414;
        const mat = tr.m.material as THREE.MeshStandardMaterial;
        mat.opacity =
          !tr.down && front > -0.8 && front < 6.5 && side < 2.3 ? 0.2 : 1;
        mat.depthWrite = mat.opacity === 1;
      }

      // Chips
      for (let i = this.chips.length - 1; i >= 0; i--) {
        const c = this.chips[i];
        c.life -= dt;
        c.v.y -= dt * 0.000018;
        c.m.position.addScaledVector(c.v, dt);
        c.m.rotation.x += dt * 0.01;
        if (c.life < 0) {
          scene.remove(c.m);
          this.chips.splice(i, 1);
        }
      }

      // Combat VFX update
      this.vfx.update(dt, hero.position);
      if (this.impactShake > 0) {
        this.impactShake = Math.max(0, this.impactShake - dt * 0.025);
      }

      // Water waves
      for (let i = 0; i < wp.count; i++) {
        wp.setY(
          i,
          Math.sin(t * 0.0015 + wp.getX(i) * 0.5) * 0.08 +
            Math.cos(t * 0.0012 + wp.getZ(i) * 0.6) * 0.08
        );
      }
      wp.needsUpdate = true;

      // Volcano smoke & occlusion
      mountain.hot.color.setHSL(0.055 + Math.sin(t * 0.003) * 0.015, 1, 0.52);
      mountain.smoke.forEach((m, i) => {
        const u = (t * 0.00009 + i / 9) % 1;
        m.position.set(
          Math.sin(i * 2.4) * 1.2 + u * 3,
          12 + u * 9,
          Math.cos(i * 2.4) * 1.2 - u * 2
        );
        m.scale.setScalar(0.7 + u * 2.2);
        (m.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - u);
      });
      {
        const behind = (
          o: { x: number; z: number },
          far: number,
          wide: number
        ) => {
          const ax = hero.position.x - o.x;
          const az = hero.position.z - o.z;
          const b = -(ax + az) / 1.414;
          return b > 0 && b < far && Math.abs(ax - az) / 1.414 < wide;
        };
        mountain.mat.opacity = behind(VOLCANO, 32, 15) ? 0.3 : 1;
        mountain.hot.opacity = mountain.mat.opacity;
        wallMat.opacity = behind(house, 12, 6) ? 0.3 : 1;
      }

      // Region check & Visit event
      const zoneId = zoneAt(hero.position.x, hero.position.z, this.indoors);
      const zone: RegionId =
        zoneId === 'outside' ? this.regionOf(hero.position.x, hero.position.z) : zoneId;
      if (zone !== this.lastRegion) {
        this.lastRegion = zone;
        this.store.recordEvent('visit', zone, 1);
      }

      // Minimap Canvas draw. This is display-only and never touches world RNG/state.
      if (this.minimapCanvas) {
        const ctx = this.minimapCanvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, 208, 208);
          if (!this.indoors) {
            ctx.drawImage(baseMap, 0, 0);
            // NPC quest markers on minimap
            for (const id of Object.keys(NPCS) as NpcId[]) {
              const npc = NPCS[id];
              const ind = this.store.getNpcIndicator(id);
              ctx.fillStyle =
                ind === 'turnin'
                  ? '#45e696'
                  : ind === 'available'
                  ? '#ffd45e'
                  : '#72b6e6';
              ctx.beginPath();
              ctx.arc(toMap(npc.x), toMap(npc.z), 4.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#0e1820';
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }

            const zoneColors: Record<RegionId, string> = {
              beach: '#f3d78d',
              forest: '#6dd17a',
              plains: '#e5d76a',
              farm: '#a9e58b',
              volcano: '#ff8455',
              house: '#e8b04a',
            };
            const zoneColor = zoneColors[zone];
            // Small north marker clarifies the fixed map orientation.
            ctx.fillStyle = 'rgba(8, 19, 27, 0.78)';
            ctx.beginPath();
            ctx.arc(104, 13, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('N', 104, 13);

            const px = toMap(hero.position.x);
            const py = toMap(hero.position.z);
            // Region-colored halo and an arrow that shows facing direction.
            ctx.fillStyle = zoneColor;
            ctx.globalAlpha = 0.38;
            ctx.beginPath();
            ctx.arc(px, py, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(Math.PI - hero.rotation.y);
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#10202a';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(0, -9);
            ctx.lineTo(6.5, 6);
            ctx.lineTo(0, 3.5);
            ctx.lineTo(-6.5, 6);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            ctx.strokeStyle = zoneColor;
            ctx.lineWidth = 3;
            ctx.strokeRect(2, 2, 204, 204);
          } else {
            // Compact room plan, mapped to the existing 10.4 x 8.4 room.
            const cx = 104;
            const cy = 101;
            const scale = 16.4;
            const roomPoint = (x: number, z: number) => ({
              x: cx + x * scale,
              y: cy + z * scale,
            });
            ctx.fillStyle = '#17222a';
            ctx.fillRect(0, 0, 208, 208);
            const left = cx - 5.2 * scale;
            const right = cx + 5.2 * scale;
            const top = cy - 4.2 * scale;
            const bottom = cy + 4.2 * scale;
            ctx.fillStyle = '#795331';
            ctx.fillRect(left + 3, top + 3, right - left - 6, bottom - top - 6);
            ctx.strokeStyle = 'rgba(231, 185, 126, 0.28)';
            ctx.lineWidth = 1;
            for (let y = top + 13; y < bottom; y += 12) {
              ctx.beginPath();
              ctx.moveTo(left + 4, y);
              ctx.lineTo(right - 4, y);
              ctx.stroke();
            }
            // Room walls with a clear entrance gap at the south wall.
            ctx.strokeStyle = '#d0a16a';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(left, top); ctx.lineTo(right, top);
            ctx.moveTo(left, top); ctx.lineTo(left, bottom);
            ctx.moveTo(right, top); ctx.lineTo(right, bottom);
            ctx.moveTo(left, bottom); ctx.lineTo(cx + 0.15 * scale, bottom);
            ctx.moveTo(cx + 1.85 * scale, bottom); ctx.lineTo(right, bottom);
            ctx.stroke();

            // Familiar landmarks inside the house: bed, workbench, stove, and door.
            const bed = roomPoint(-3.35, -1.15);
            ctx.fillStyle = '#3f6fa8';
            ctx.fillRect(bed.x - 12, bed.y - 20, 24, 40);
            ctx.strokeStyle = '#d9c6a7';
            ctx.lineWidth = 2;
            ctx.strokeRect(bed.x - 12, bed.y - 20, 24, 40);
            const bench = roomPoint(1.9, -3.3);
            ctx.fillStyle = '#bd8a4d';
            ctx.fillRect(bench.x - 12, bench.y - 5, 24, 10);
            const stove = roomPoint(3.9, -2.2);
            ctx.fillStyle = '#9b9b9b';
            ctx.fillRect(stove.x - 8, stove.y - 10, 16, 20);
            ctx.fillStyle = '#ff9b43';
            ctx.fillRect(stove.x - 3, stove.y + 3, 6, 5);
            const door = roomPoint(1, 3.2);
            ctx.fillStyle = '#f0c95c';
            ctx.beginPath();
            ctx.arc(door.x, door.y, 4, 0, Math.PI * 2);
            ctx.fill();

            const player = roomPoint(hero.position.x - ROOM.x, hero.position.z - ROOM.z);
            ctx.fillStyle = 'rgba(93, 208, 255, 0.35)';
            ctx.beginPath();
            ctx.arc(player.x, player.y, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.save();
            ctx.translate(player.x, player.y);
            ctx.rotate(Math.PI - hero.rotation.y);
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#10202a';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(0, -8); ctx.lineTo(6, 5); ctx.lineTo(0, 3); ctx.lineTo(-6, 5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
            ctx.strokeStyle = '#75d4ff';
            ctx.lineWidth = 3;
            ctx.strokeRect(2, 2, 204, 204);
          }
        }
      }

      marker.scale.setScalar(1 + Math.sin(t * 0.008) * 0.12);

      // Camera smooth follow & volcano pull-back
      const h = hero.position;
      const near = this.indoors
        ? 0
        : Math.max(
            0,
            Math.min(1, (36 - Math.hypot(h.x - VOLCANO.x, h.z - VOLCANO.z)) / 14)
          );
      const viewScale =
        this.store.state.settings?.viewMode === 'wide' ? 0.72 : 1.0;
      const zoom = this.indoors
        ? Math.min(1, (cam.right - cam.left) / 14)
        : (1 / (1 + 0.85 * near)) * viewScale;
      if (this.snapCam || Math.abs(cam.zoom - zoom) > 0.002) {
        cam.zoom += (zoom - cam.zoom) * (this.snapCam ? 1 : 0.06);
        this.snapCam = false;
        cam.updateProjectionMatrix();
      }
      const eye = this.indoors ? { x: ROOM.x, z: ROOM.z } : h;
      const shakeAmt = hero.userData.shake * 0.02 + this.impactShake * 0.04;
      const sx = shakeAmt ? (Math.random() - 0.5) * shakeAmt : 0;
      const sz = shakeAmt ? (Math.random() - 0.5) * shakeAmt : 0;
      cam.position.set(eye.x + 30 + sx, 28, eye.z + 30 + sz);
      cam.lookAt(eye.x, 1, eye.z);
      sun.position.set(h.x + 8, 22, h.z - 2);
      sun.target.position.copy(h);

      this.renderer.render(scene, cam);
      this.benchmarkRecorder?.recordFrame(t);

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 100) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
    });

    this.emitHud();
  }

  public dispose(): void {
    this.disposed = true;
    this.benchmarkRecorder?.dispose();
    this.benchmarkRecorder = undefined;
    if (this.benchmarkRunner) {
      const devWindow = window as Window & {
        __AVALLON_RUN_ISLAND_BENCHMARK__?: (options?: IslandBenchmarkOptions) => Promise<unknown>;
      };
      if (devWindow.__AVALLON_RUN_ISLAND_BENCHMARK__ === this.benchmarkRunner) {
        delete devWindow.__AVALLON_RUN_ISLAND_BENCHMARK__;
      }
      this.benchmarkRunner = undefined;
    }
    if (this.runtimeManifestExporter) {
      const devWindow = window as Window & {
        __AVALLON_EXPORT_ISLAND_MANIFEST__?: () => Promise<unknown>;
      };
      if (devWindow.__AVALLON_EXPORT_ISLAND_MANIFEST__ === this.runtimeManifestExporter) {
        delete devWindow.__AVALLON_EXPORT_ISLAND_MANIFEST__;
      }
      this.runtimeManifestExporter = undefined;
    }
    this.heroSkinToken += 1;
    this.detachFikitHero?.();
    this.detachFikitHero = null;
    this.vfx?.dispose();
    this.heroPlate?.dispose();
    for (const o of this.wolves) o.plate.dispose();
    this.resizeObserver?.disconnect();
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('pointercancel', this.onPointerUpBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onVisibilityChangeBound);
    if (this.renderer) {
      this.renderer.domElement.removeEventListener(
        'webglcontextlost',
        this.onContextLostBound
      );
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.onContextRestoredBound
      );
      this.renderer.setAnimationLoop(null);
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}
