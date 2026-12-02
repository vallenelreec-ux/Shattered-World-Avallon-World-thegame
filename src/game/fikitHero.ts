import * as THREE from 'three';
import {
  GLTFLoader,
  type GLTF,
} from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { WarriorActionType, WarriorRig } from './models';
import type { WeaponId } from './types';

/**
 * Replaces the playable hero's procedural body with the Polyfork
 * "adventurer" (human warrior + backpack) while keeping every gameplay
 * system (movement, combat, camera, nameplate) untouched.
 *
 * The GLB has Idle / Walk / Run clips baked in, so no external CDN is used.
 */
const HERO_URL = '/assets/characters/human-warrior.glb';
const BACKPACK_URL = '/assets/characters/adventurer-backpack.glb';

/** Visual configuration for one of the playable classes. */
export interface FikitHeroSkin {
  modelUrl: string;
  /** Node that holds the baked class weapon; it is shown as-is. */
  weaponNode?: string;
  /** Attach the adventurer backpack (legacy hero only). */
  backpack?: boolean;
  /** Uniform scale on top of the model's native size. */
  scale?: number;
}

const DEFAULT_SKIN: FikitHeroSkin = {
  modelUrl: HERO_URL,
  backpack: true,
  scale: 1,
};

const ACTION_DURATION: Record<WarriorActionType, number> = {
  slash: 850,
  whirl: 1700,
  ultimate: 2800,
  warcry: 900,
  dash: 450,
  selfheal: 900,
  shoot: 550,
  cast: 650,
  backstep: 520,
  chop: 700,
  mine: 800,
  pick: 900,
};

const loader = new GLTFLoader();

function load(url: string): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}

function prepare(model: THREE.Object3D): void {
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
  });
}

type Locomotion = 'idle' | 'walk' | 'run';

/**
 * Adds the animated adventurer as a sibling of the invisible procedural hero.
 * Returns a cleanup function, or null if the model could not be loaded.
 */
export async function attachFikitHero(
  hero: WarriorRig,
  scene: THREE.Scene,
  getWeapon: () => WeaponId,
  skin: FikitHeroSkin = DEFAULT_SKIN
): Promise<(() => void) | null> {
  try {
    const gltf = await load(skin.modelUrl);
    const model = gltf.scene;
    prepare(model);
    model.scale.setScalar(skin.scale ?? 1);

    // The pack is cosmetic; a load failure must not block the hero skin.
    if (skin.backpack) {
      try {
        const packGltf = await load(BACKPACK_URL);
        const pack = packGltf.scene;
        pack.position.set(0, 0.92, -0.34);
        // Pack flap faces +Z; a character's back faces -Z.
        pack.rotation.y = Math.PI;
        prepare(pack);
        model.add(pack);
      } catch {
        /* keep the adventurer without the backpack */
      }
    }

    const heldSword = model.getObjectByName('attach-held-arming-sword');
    const heldShield = model.getObjectByName('attach-held-round-wooden-shield');
    const applyWeapon = (weapon: WeaponId) => {
      // A class model ships its own permanently anchored weapon.
      if (skin.weaponNode) {
        const classWeapon = model.getObjectByName(skin.weaponNode);
        if (classWeapon) classWeapon.visible = true;
        return;
      }
      const sword = weapon === 'sword';
      if (heldSword) heldSword.visible = sword;
      if (heldShield) heldShield.visible = sword;
    };
    applyWeapon(getWeapon());

    const tilt = new THREE.Group();
    tilt.add(model);

    const visual = new THREE.Group();
    visual.name = 'fikit-hero';
    visual.add(tilt);
    scene.add(visual);

    // Hide the procedural body only after the replacement is ready.
    hero.visible = false;

    const mixer = new THREE.AnimationMixer(model);
    const byName = (name: string) =>
      gltf.animations.find((c) => c.name.toLowerCase() === name);
    const clips: Record<Locomotion, THREE.AnimationAction | null> = {
      idle: byName('idle') ? mixer.clipAction(byName('idle')!) : null,
      walk: byName('walk') ? mixer.clipAction(byName('walk')!) : null,
      run: byName('run') ? mixer.clipAction(byName('run')!) : null,
    };
    let locomotion: Locomotion = 'idle';
    clips.idle?.play();

    const fadeTo = (next: Locomotion) => {
      if (next === locomotion) return;
      const from = clips[locomotion];
      const to = clips[next];
      if (!to) return;
      to.reset();
      to.setEffectiveTimeScale(1);
      to.setEffectiveWeight(1);
      to.play();
      if (from) to.crossFadeFrom(from, 0.18, true);
      locomotion = next;
    };

    const baseUpdate = hero.userData.update;
    const baseAttack = hero.userData.attack;
    const baseCancel = hero.userData.cancel;
    const baseSetWeapon = hero.userData.setWeaponType;

    let lastT = -1;
    let actionType: WarriorActionType | null = null;
    let actionStart = -1;

    hero.userData.setWeaponType = (weapon: WeaponId) => {
      baseSetWeapon(weapon);
      applyWeapon(weapon);
    };
    hero.userData.attack = (type: WarriorActionType) => {
      baseAttack(type);
      actionType = type;
      actionStart = lastT;
    };
    hero.userData.cancel = () => {
      baseCancel();
      actionType = null;
    };

    hero.userData.update = (t: number, walking: boolean, crouching = false) => {
      baseUpdate(t, walking, crouching);

      const dt = lastT < 0 ? 0 : Math.min(0.05, Math.max(0, (t - lastT) / 1000));
      lastT = t;
      mixer.update(dt);

      fadeTo(walking ? (crouching ? 'walk' : 'run') : 'idle');

      visual.position.copy(hero.position);
      visual.quaternion.copy(hero.quaternion);

      tilt.position.set(0, 0, 0);
      tilt.rotation.set(0, 0, 0);
      tilt.scale.setScalar(1);

      if (actionType) {
        const k = actionStart < 0 ? 1 : (t - actionStart) / ACTION_DURATION[actionType];
        if (k >= 1) {
          actionType = null;
        } else {
          const u = Math.max(0, Math.min(1, k));
          const s = Math.sin(u * Math.PI);
          switch (actionType) {
            case 'whirl':
              tilt.rotation.y = u * Math.PI * 2;
              break;
            case 'ultimate':
              tilt.position.y = s * 0.25;
              tilt.rotation.y = u * Math.PI * 2;
              break;
            case 'warcry':
              tilt.scale.setScalar(1 + s * 0.06);
              break;
            case 'cast':
              tilt.position.y = s * 0.16;
              break;
            case 'selfheal':
              tilt.position.y = s * 0.1;
              break;
            case 'chop':
            case 'mine':
            case 'pick':
              tilt.rotation.x = s * 0.42;
              break;
            case 'slash':
              tilt.rotation.x = s * 0.2;
              tilt.rotation.z = Math.sin(u * Math.PI * 2) * 0.12;
              break;
            case 'shoot':
              tilt.rotation.x = -s * 0.08;
              break;
            case 'dash':
              tilt.position.z = s * 0.24;
              break;
            case 'backstep':
              tilt.position.z = -s * 0.24;
              break;
          }
        }
      }

      if (!actionType) {
        tilt.position.set(0, 0, 0);
        tilt.rotation.set(0, 0, 0);
        tilt.scale.setScalar(1);
      }
    };

    return () => {
      hero.userData.update = baseUpdate;
      hero.userData.attack = baseAttack;
      hero.userData.cancel = baseCancel;
      hero.userData.setWeaponType = baseSetWeapon;
      hero.visible = true;
      scene.remove(visual);
      mixer.stopAllAction();
    };
  } catch (err) {
    console.warn('[fikitHero] could not load the adventurer model', err);
    return null;
  }
}
