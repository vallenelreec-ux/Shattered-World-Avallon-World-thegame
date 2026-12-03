import type { ClassDef } from './ClassDef';

export const mage: ClassDef = {
  id: 'mage',
  name: 'الساحر',
  tagline: 'سحر من بعيد — ضرر قوي وهش',
  description:
    'كيضرب بالسحر من بعيد، أعلى ضرر وأقل دفاع. كيقدر يرفع درع سحري مؤقت وكيشحن طاقة باش يطلق ضربة قوية.',
  icon: '🔮',
  modelUrl: '/assets/characters/human-mage.glb',
  weaponNode: 'attach-held-magic-wand',
  scale: 1,
  resource: 'mana',
  accent: '#a78bfa',
  stats: {
    maxHp: 85,
    attack: 16,
    defense: 3,
    speed: 1,
    reach: 8,
  },
  clips: {
    idle: 'Idle',
    walk: 'Walk',
    run: 'Run',
    light: 'Spell cast',
    heavy: 'Spell raise',
    skill1: 'Spell cast',
    skill2: 'Spell raise',
    skill3: 'Spell lower',
    ultimate: 'Spell idle',
    hit: 'Hit chest',
    death: 'Death',
  },
};
