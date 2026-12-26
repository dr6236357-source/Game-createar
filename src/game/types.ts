export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type PowerUpType = 'chai' | 'turbo' | 'magnet';

export type ItemType = 'samosa' | PowerUpType | 'car' | 'cone' | 'barricade';

export type VehicleVariant = 'ambassador' | 'hatchback' | 'tempo' | 'taxi';

export interface RoadEntity {
  id: number;
  lane: number;
  x: number;
  y: number;
  type: ItemType;
  variant: VehicleVariant;
  speedFactor: number;
  width: number;
  height: number;
  nearMissed: boolean;
  magnetized: boolean;
  phase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'spark' | 'crumb' | 'steam';
  rotation: number;
  vRot: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  subText?: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface CheckpointArch {
  y: number;
  label: string;
  distanceM: number;
  passed: boolean;
}

export interface RoadsideProp {
  side: 'left' | 'right';
  y: number;
  kind: 'tree' | 'palm' | 'gulmohar' | 'stall' | 'sign' | 'lamp';
  variant: number;
  signText?: string;
}

export interface HudSnapshot {
  state: GameState;
  score: number;
  best: number;
  samosas: number;
  chaiCups: number;
  turbos: number;
  magnets: number;
  distanceM: number;
  combo: number;
  comboTimer: number; // 0 to 1
  speedKmh: number;
  invincibleRatio: number; // 0 to 1 (Kulhad Chai)
  invincibleSec: number;
  turboRatio: number; // 0 to 1 (Turbo)
  turboSec: number;
  magnetRatio: number; // 0 to 1 (Magnet)
  magnetSec: number;
  nearMisses: number;
  checkpoint: string;
  isNewBest: boolean;
  crashReason: 'car' | 'cone' | 'barricade' | null;
  muted: boolean;
}

export const LANE_COUNT = 3;

export const POWERUP_DURATIONS = {
  chai: 6.0,   // Temporary invincibility
  turbo: 5.0,  // High speed without danger
  magnet: 7.0, // Auto-pull nearby samosas
} as const;

export const CHECKPOINTS = [
  { distanceM: 0, label: 'Gali Naka' },
  { distanceM: 180, label: 'Station Road' },
  { distanceM: 400, label: 'Main Chowk' },
  { distanceM: 680, label: 'Bazaar Lane' },
  { distanceM: 1000, label: 'College Mod' },
  { distanceM: 1400, label: 'Chai Tapri Express' },
];

export const SHOP_SIGNS = [
  'SHARMA CHAI',
  'GARAM SAMOSA',
  'CHOTU TAPRI',
  'JALEBI HOUSE',
  'BUN MASKA',
  'LASSI CORNER',
  'MASALA CHAI',
  'CUTTING CHAI',
];

export const BEST_SCORE_STORAGE_KEY = 'chaiBest';
export const MUTE_STORAGE_KEY = 'chaiMuted';
