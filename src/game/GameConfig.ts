/** All balancing numbers live here. */

export type SteeringMode = 'tank' | 'arcade';

export const RUN = {
  /** The final boss arrives at 15:00. Killing it wins the run. */
  bossSpawnTime: 15 * 60,
  finalAssaultTime: 13.5 * 60,
  bossIntro: 3.2,
};

export const PLAYER = {
  maxHealth: 100,
  /** Grace period after a hit, so a crowd cannot delete the health bar in a blink. */
  invulnerability: 0.7,
  halfWidth: 2.15,
  halfLength: 2.85,
  /** Radius used against walls and props. */
  bodyRadius: 2.3,

  maxForwardSpeed: 10.5,
  maxReverseSpeed: 6,
  acceleration: 20,
  braking: 34,
  coasting: 12,
  /** Radians per second at standstill and at full speed. */
  turnRateSlow: 2.7,
  turnRateFast: 2.05,
  turnResponse: 11,
  /** How quickly sideways slide dies out. Lower is more drift. */
  grip: 7.5,

  arcadeTurnRate: 4.6,

  dashSpeed: 25,
  dashDuration: 0.3,
  dashCooldown: 8,

  pickupRadius: 2.9,
  magnetRadius: 6,
};

export const CAMERA = {
  fov: 28,
  pitchDegrees: 56,
  distance: 44,
  minZoom: 0.6,
  maxZoom: 1.35,
  followRate: 7,
  lookAhead: 0.32,
};

export const ARENA = {
  halfSize: 90,
  clearRadius: 15,
  seed: 4127,
};

export const LIMITS = {
  maxEnemies: 200,
  projectiles: 320,
  enemyShots: 160,
  pickups: 350,
  particles: 1800,
};

/* ------------------------------------------------------------------ */
/* Enemies                                                             */
/* ------------------------------------------------------------------ */

export type EnemyId = 'grunt' | 'runner' | 'brute' | 'spitter' | 'exploder' | 'elite' | 'boss';

/** How an enemy thinks. See enemies/behaviors.ts. */
export type EnemyBehavior = 'chase' | 'ranged' | 'bomber' | 'charger' | 'boss';

export interface EnemyDefinition {
  id: EnemyId;
  name: string;
  behavior: EnemyBehavior;
  health: number;
  speed: number;
  radius: number;
  /** Damage on touch. */
  damage: number;
  attackInterval: number;
  xp: number;
  /** Knockback and shoving are divided by this. */
  mass: number;
  /** Leg cycle speed per unit travelled. */
  stride: number;
  /** Size of death effects. */
  size: number;
  /** Height that shots aim for. */
  aimHeight: number;
  /** Share of the spawn budget it uses. */
  cost: number;
  /** Largest number in one pack. */
  pack: number;
  /** Debris and spark colour on death, sRGB hex. */
  color: number;
}

const COMMON = { attackInterval: 0.9, mass: 1, size: 1, aimHeight: 0.85 };

export const ENEMIES: Record<EnemyId, EnemyDefinition> = {
  grunt: { ...COMMON, id: 'grunt', name: 'Grunt', behavior: 'chase', health: 20, speed: 4.3, radius: 0.62, damage: 5, xp: 1, stride: 2.5, cost: 1, pack: 6, color: 0xb5402c },
  runner: { ...COMMON, id: 'runner', name: 'Runner', behavior: 'chase', health: 12, speed: 7.6, radius: 0.48, damage: 4, xp: 1, stride: 1.7, cost: 1, pack: 5, color: 0xe0a02e, size: 0.8 },
  brute: { ...COMMON, id: 'brute', name: 'Brute', behavior: 'chase', health: 150, speed: 2.7, radius: 1.15, damage: 10, xp: 5, stride: 1.5, mass: 5, cost: 4, pack: 2, color: 0x56607c, size: 1.8, aimHeight: 1.2, attackInterval: 1.2 },
  spitter: { ...COMMON, id: 'spitter', name: 'Spitter', behavior: 'ranged', health: 28, speed: 4, radius: 0.66, damage: 4, xp: 2, stride: 2.3, cost: 2, pack: 3, color: 0x7a4f9a },
  exploder: { ...COMMON, id: 'exploder', name: 'Exploder', behavior: 'bomber', health: 26, speed: 5.4, radius: 0.72, damage: 0, xp: 2, stride: 2.4, cost: 1.6, pack: 3, color: 0x3c3a3a, size: 1.1 },
  elite: { ...COMMON, id: 'elite', name: 'Warden', behavior: 'charger', health: 520, speed: 3.9, radius: 1.35, damage: 8, xp: 25, stride: 1.35, mass: 9, cost: 0, pack: 1, color: 0xd9cfae, size: 2.4, aimHeight: 1.5, attackInterval: 1 },
  boss: { ...COMMON, id: 'boss', name: 'Scrap Titan', behavior: 'boss', health: 17000, speed: 3.1, radius: 2.9, damage: 18, xp: 0, stride: 0.75, mass: 1000, cost: 0, pack: 1, color: 0x7a2018, size: 5, aimHeight: 2, attackInterval: 1 },
};

/** Largest body radius, so spatial queries reach far enough. */
export const MAX_ENEMY_RADIUS = Math.max(...Object.values(ENEMIES).map((e) => e.radius));

export const SPITTER = { near: 9, far: 13.5, range: 17, windup: 0.7, cooldown: 4, shotSpeed: 10, shotDamage: 6 };
export const EXPLODER = { trigger: 2.1, fuse: 0.75, radius: 3.6, damage: 18, hordeDamage: 60 };
export const ELITE = {
  auraRadius: 9, auraSpeed: 1.35, auraInterval: 1.6,
  chargeRange: 15, chargeWindup: 0.95, chargeSpeed: 23, chargeTime: 0.7, chargeCooldown: 5.5, chargeDamage: 18, laneWidth: 3,
  /** Armor the tank gets back for destroying one. */
  repair: 20,
};
export const BOSS = {
  /** Below this share of health it attacks faster and harder. */
  rage: 0.5,
  pause: [2, 1.25],
  /** Share of full armor the tank gets back when it appears. */
  repair: 0.6,
  volley: { windup: 0.8, bursts: [2, 3], gap: 0.4, shots: [6, 8], spread: 1.05, speed: 11, damage: 9 },
  slam: { windup: 1.15, radius: 9.5, damage: 25, shots: 18, speed: 9 },
  barrage: { count: [5, 7], radius: 3, delay: 1.4, stagger: 0.15, damage: 15 },
  /** Spawns during the fight. */
  escort: { spawnPerSecond: 3.5, maxActive: 40 },
};

/** Seconds at which a Warden joins the hunt. */
export const ELITE_TIMES = [180, 330, 450, 560, 650, 730, 800, 860];

export interface WavePoint {
  time: number;
  /** Relative chance of each pack type. */
  mix: Partial<Record<EnemyId, number>>;
}

/** Which packs appear when. Interpolated between points. */
export const WAVES: WavePoint[] = [
  { time: 0, mix: { grunt: 1 } },
  { time: 40, mix: { grunt: 1, runner: 0 } },
  { time: 90, mix: { grunt: 1, runner: 0.4 } },
  { time: 130, mix: { grunt: 1, runner: 0.4, spitter: 0 } },
  { time: 210, mix: { grunt: 1, runner: 0.4, spitter: 0.2, exploder: 0 } },
  { time: 290, mix: { grunt: 1, runner: 0.45, spitter: 0.22, exploder: 0.3, brute: 0 } },
  { time: 400, mix: { grunt: 1, runner: 0.5, spitter: 0.24, exploder: 0.32, brute: 0.35 } },
  { time: 660, mix: { grunt: 0.8, runner: 0.65, spitter: 0.26, exploder: 0.45, brute: 0.55 } },
  { time: 900, mix: { grunt: 0.6, runner: 0.7, spitter: 0.28, exploder: 0.5, brute: 0.65 } },
];

export interface DifficultyPoint {
  time: number;
  spawnPerSecond: number;
  maxActive: number;
  health: number;
  speed: number;
}

/** Interpolated by the DifficultyDirector. Health and speed are multipliers. */
export const DIFFICULTY: DifficultyPoint[] = [
  { time: 0, spawnPerSecond: 0.8, maxActive: 24, health: 1, speed: 1 },
  { time: 60, spawnPerSecond: 1.3, maxActive: 40, health: 1.1, speed: 1 },
  { time: 180, spawnPerSecond: 2.7, maxActive: 80, health: 1.35, speed: 1.05 },
  { time: 360, spawnPerSecond: 4.8, maxActive: 120, health: 1.75, speed: 1.08 },
  { time: 600, spawnPerSecond: 7.5, maxActive: 165, health: 2.5, speed: 1.12 },
  { time: 900, spawnPerSecond: 9.5, maxActive: 190, health: 3.2, speed: 1.15 },
];

/* ------------------------------------------------------------------ */
/* Weapons                                                             */
/* ------------------------------------------------------------------ */

export type MountedWeaponId =
  | 'autocannon'
  | 'rockets'
  | 'flamethrower'
  | 'tesla'
  | 'mortar'
  | 'railgun';
export type WeaponId = MountedWeaponId | 'cannon';

export const MAX_RANK = 3;

export interface WeaponRankDefinition {
  /** What this rank changes, in player language. */
  summary: string;
  damage: number;
  cooldown: number;
  range: number;
  /** Shots per burst, rockets per volley or shells per salvo. */
  count?: number;
  /** Seconds between shots in a burst. */
  interval?: number;
  /** Explosion radius. */
  blast?: number;
  /** Extra enemies a shot passes through. */
  pierce?: number;
  /** Extra enemies an arc jumps to, and how far each jump reaches. */
  chains?: number;
  chainRange?: number;
  /** Half of the flame cone's angle, in radians. */
  cone?: number;
  burnDps?: number;
  burnTime?: number;
  /** Flame-on time, or railgun charge-up time. */
  duration?: number;
  /** Extra damage while driving fast, as a fraction. Set by a synergy. */
  rush?: number;
}

export type Rarity = 'common' | 'rare';

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  short: string;
  description: string;
  /** Accent colour on the model and in the HUD, sRGB hex. */
  accent: number;
  /** Radians per second. */
  turnSpeed: number;
  /** Units per second, for weapons with travelling shots. */
  projectileSpeed: number;
  minRange?: number;
  rarity: Rarity;
  ranks: WeaponRankDefinition[];
}

export const WEAPONS: Record<WeaponId, WeaponDefinition> = {
  cannon: {
    id: 'cannon',
    rarity: 'common',
    name: 'Main Cannon',
    short: 'Cannon',
    description: 'Heavy shell with a small blast.',
    accent: 0xd9c58a,
    turnSpeed: 5.5,
    projectileSpeed: 46,
    ranks: [
      { summary: 'Single barrel', damage: 26, cooldown: 0.9, range: 20, blast: 1.7 },
      { summary: 'Longer barrel, bigger blast', damage: 44, cooldown: 0.8, range: 23, blast: 2.3 },
      { summary: 'Twin barrels, double fire rate', damage: 56, cooldown: 0.42, range: 25, blast: 2.6 },
    ],
  },
  autocannon: {
    id: 'autocannon',
    rarity: 'common',
    name: 'Twin Autocannon',
    short: 'Autocannon',
    description: 'Fast bursts at the nearest enemy.',
    accent: 0xf2b632,
    turnSpeed: 9,
    projectileSpeed: 44,
    ranks: [
      { summary: 'Two barrels', damage: 11, cooldown: 0.7, range: 16, count: 6, interval: 0.075, pierce: 0 },
      { summary: 'Third barrel, longer bursts', damage: 14, cooldown: 0.6, range: 17.5, count: 9, interval: 0.06, pierce: 0 },
      { summary: 'Fourth barrel, shots pierce once', damage: 17, cooldown: 0.5, range: 19, count: 12, interval: 0.05, pierce: 1 },
    ],
  },
  rockets: {
    id: 'rockets',
    rarity: 'common',
    name: 'Rocket Pods',
    short: 'Rockets',
    description: 'Homing rockets that hit groups.',
    accent: 0xe2482f,
    turnSpeed: 4.5,
    projectileSpeed: 25,
    ranks: [
      { summary: '2 rockets per volley', damage: 24, cooldown: 2.6, range: 21, count: 2, interval: 0.14, blast: 2.4 },
      { summary: '4 rockets per volley', damage: 30, cooldown: 2.5, range: 23, count: 4, interval: 0.11, blast: 2.7 },
      { summary: '6 rockets, wider blast', damage: 40, cooldown: 2.3, range: 25, count: 6, interval: 0.09, blast: 3.1 },
    ],
  },
  flamethrower: {
    id: 'flamethrower',
    rarity: 'common',
    name: 'Flamethrower',
    short: 'Flamer',
    description: 'Short cone of fire that keeps burning.',
    accent: 0xff8a1f,
    turnSpeed: 5,
    projectileSpeed: 0,
    ranks: [
      { summary: 'Single nozzle', damage: 34, cooldown: 0.9, range: 8, cone: 0.3, burnDps: 9, burnTime: 2, duration: 1.8 },
      { summary: 'Second nozzle, wider cone', damage: 54, cooldown: 0.75, range: 9.2, cone: 0.42, burnDps: 15, burnTime: 2.5, duration: 2.3 },
      { summary: 'Triple nozzle, long reach', damage: 84, cooldown: 0.55, range: 10.8, cone: 0.52, burnDps: 24, burnTime: 3, duration: 3 },
    ],
  },
  tesla: {
    id: 'tesla',
    rarity: 'rare',
    name: 'Tesla Coil',
    short: 'Tesla',
    description: 'Lightning that jumps between enemies.',
    accent: 0x5ab8ff,
    turnSpeed: 0,
    projectileSpeed: 0,
    ranks: [
      { summary: 'Jumps to 3 more enemies', damage: 18, cooldown: 1.15, range: 11, chains: 3, chainRange: 5 },
      { summary: 'Jumps to 5 more enemies', damage: 27, cooldown: 0.95, range: 12.5, chains: 5, chainRange: 5.5 },
      { summary: 'Jumps to 9 more enemies', damage: 40, cooldown: 0.75, range: 14, chains: 9, chainRange: 6.2 },
    ],
  },
  mortar: {
    id: 'mortar',
    rarity: 'common',
    name: 'Mortar',
    short: 'Mortar',
    description: 'Lobs shells into distant crowds.',
    accent: 0x9fc05a,
    turnSpeed: 3.2,
    projectileSpeed: 0,
    minRange: 6,
    ranks: [
      { summary: 'One shell', damage: 48, cooldown: 3, range: 25, count: 1, interval: 0.2, blast: 3.4 },
      { summary: 'Second tube', damage: 62, cooldown: 2.8, range: 27, count: 2, interval: 0.2, blast: 3.8 },
      { summary: 'Third tube, bigger blast', damage: 84, cooldown: 2.5, range: 30, count: 3, interval: 0.17, blast: 4.4 },
    ],
  },
  railgun: {
    id: 'railgun',
    rarity: 'rare',
    name: 'Railgun',
    short: 'Railgun',
    description: 'Charges, then cuts through a whole line.',
    accent: 0xb47cff,
    turnSpeed: 4,
    projectileSpeed: 0,
    ranks: [
      { summary: 'Hits 5 enemies in a line', damage: 95, cooldown: 2.2, range: 24, pierce: 4, duration: 0.65 },
      { summary: 'Hits 9 enemies, charges faster', damage: 150, cooldown: 1.9, range: 27, pierce: 8, duration: 0.5 },
      { summary: 'Hits everything in the line', damage: 240, cooldown: 1.5, range: 31, pierce: 999, duration: 0.38 },
    ],
  },
};

export const MOUNTED_WEAPONS: MountedWeaponId[] = [
  'autocannon',
  'rockets',
  'flamethrower',
  'tesla',
  'mortar',
  'railgun',
];

/* ------------------------------------------------------------------ */
/* Progression                                                         */
/* ------------------------------------------------------------------ */

/** XP for the next level is base + linear * level + quadratic * level^2. */
export const LEVELS = { base: 5, linear: 3, quadratic: 0.26 };

export const OFFERS = {
  count: 3,
  newWeapon: 3,
  weaponRank: 3,
  vehicle: 1.6,
  /** At zero health. Scales down to nothing at full health. */
  repair: 6,
  rarity: { common: 1, rare: 0.6 } as Record<Rarity, number>,
};

export type VehicleUpgradeId = 'armor' | 'engine' | 'tracks' | 'optics' | 'loader' | 'targeting' | 'booster';

export interface UpgradeDefinition {
  id: VehicleUpgradeId;
  name: string;
  effect: string;
  /** Effect per rank. TankStats.ts says what each number changes. */
  amount: number;
  secondary?: number;
  accent: number;
}

/** Every vehicle upgrade has MAX_RANK ranks and adds parts to the tank. */
export const VEHICLE_UPGRADES: Record<VehicleUpgradeId, UpgradeDefinition> = {
  armor: { id: 'armor', name: 'Reinforced Armor', effect: '+25 maximum armor, and hits do 10% less damage.', amount: 25, secondary: 0.1, accent: 0x9fb06a },
  engine: { id: 'engine', name: 'Engine Tuning', effect: '+10% top speed and acceleration.', amount: 0.1, accent: 0xd98b3a },
  tracks: { id: 'tracks', name: 'Improved Tracks', effect: '+15% turning speed and grip.', amount: 0.15, accent: 0xd8b04a },
  optics: { id: 'optics', name: 'XP Optics', effect: 'Collects XP from 35% further away.', amount: 0.35, accent: 0x35d99a },
  loader: { id: 'loader', name: 'Rapid Loader', effect: 'All weapons reload 9% faster.', amount: 0.09, accent: 0xe0b848 },
  targeting: { id: 'targeting', name: 'Targeting Computer', effect: '+10% range for all weapons.', amount: 0.1, accent: 0x7fd4ff },
  booster: { id: 'booster', name: 'Emergency Booster', effect: 'Dash recharges 1.5 s sooner and lasts longer.', amount: 1.5, secondary: 0.05, accent: 0xff7a3a },
};
export const VEHICLE_UPGRADE_IDS = Object.keys(VEHICLE_UPGRADES) as VehicleUpgradeId[];

export const REPAIR = { name: 'Field Repairs', effect: 'Restores 45 armor now.', amount: 45, accent: 0xf1ead8 };
/** Restored when a level-up finds nothing left to offer. */
export const MAXED_OUT_REPAIR = 15;

/** A vehicle upgrade that also improves one weapon. Values are per rank. */
export interface Synergy {
  upgrade: VehicleUpgradeId;
  weapon: MountedWeaponId;
  text: string;
  stat: 'blast' | 'chains' | 'pierce' | 'rush';
  mode: 'add' | 'scale';
  amount: number;
}

export const SYNERGIES: Synergy[] = [
  { upgrade: 'targeting', weapon: 'rockets', text: '+10% blast radius', stat: 'blast', mode: 'scale', amount: 0.1 },
  { upgrade: 'targeting', weapon: 'railgun', text: 'hits 2 more enemies', stat: 'pierce', mode: 'add', amount: 2 },
  { upgrade: 'loader', weapon: 'tesla', text: '+1 lightning jump', stat: 'chains', mode: 'add', amount: 1 },
  { upgrade: 'engine', weapon: 'flamethrower', text: '+20% damage while driving fast', stat: 'rush', mode: 'add', amount: 0.2 },
];

/* ------------------------------------------------------------------ */
/* Tank mounting geometry                                              */
/* ------------------------------------------------------------------ */

export const DECK_HEIGHT = 1.4;

/**
 * Every mounted weapon must fit in a cylinder of this size around its mount,
 * whatever direction it aims. The six cylinders do not touch each other or the
 * turret, and the main cannon swings above them, so any weapon can go on any
 * mount without clipping. tests/mounts.test.ts enforces this.
 */
export const MOUNT_ENVELOPE = { radius: 0.78, height: 0.95 };

export interface HardpointDefinition {
  name: string;
  x: number;
  z: number;
}

/** Local -Z is the front of the tank. Listed in the order they fill up. */
export const HARDPOINTS: HardpointDefinition[] = [
  { name: 'front-left', x: -1.5, z: -1.68 },
  { name: 'front-right', x: 1.5, z: -1.68 },
  { name: 'mid-left', x: -1.72, z: 0 },
  { name: 'mid-right', x: 1.72, z: 0 },
  { name: 'rear-left', x: -1.5, z: 1.68 },
  { name: 'rear-right', x: 1.5, z: 1.68 },
];
