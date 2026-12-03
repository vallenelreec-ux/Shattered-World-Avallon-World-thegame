import type { ClassDef } from './ClassDef';

export const knight: ClassDef = {
  id: 'knight',
  name: 'الفارس',
  tagline: 'درع وسيف — كيتحمّل بزاف',
  description:
    'مدرّع كيقاتل من قريب، عندو أعلى HP وأقوى دفاع. كيتعلّم الضربة الدرعية باش يوقف الهجوم ويبعّد الأعداء.',
  icon: '🛡️',
  modelUrl: '/assets/characters/human-knight.glb',
  weaponNode: 'attach-held-arming-sword',
  scale: 1,
  resource: 'aura',
  accent: '#e8b04a',
  stats: {
    maxHp: 140,
    attack: 12,
    defense: 8,
    speed: 0.9,
    reach: 1.7,
  },
  clips: {
    idle: 'Idle',
    walk: 'Walk',
    run: 'Run',
    light: 'Sword slash A',
    heavy: 'Sword combo',
    skill1: 'Shield bash',
    skill2: 'Sword block',
    skill3: 'Sword slash B',
    ultimate: 'Shield break',
    hit: 'Hit chest',
    death: 'Death',
  },
};
