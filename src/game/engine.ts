import { soundEngine } from './audio';
import { computeRoadMetrics, getLaneCenterX, renderFrame, RoadMetrics } from './renderer';
import {
  BEST_SCORE_STORAGE_KEY,
  CHECKPOINTS,
  CheckpointArch,
  FloatingText,
  GameState,
  HudSnapshot,
  LANE_COUNT,
  Particle,
  POWERUP_DURATIONS,
  PowerUpType,
  RoadEntity,
  RoadsideProp,
  SHOP_SIGNS,
  VehicleVariant,
} from './types';

const VEHICLE_VARIANTS: VehicleVariant[] = ['ambassador', 'hatchback', 'tempo', 'taxi'];
const POWERUP_POOL: PowerUpType[] = ['chai', 'turbo', 'magnet'];

export class ChaiDashEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private metrics: RoadMetrics;
  private dpr = 1;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private lastHudPush = 0;
  private elapsedTime = 0;

  // Game state
  private state: GameState = 'TITLE_MENU';
  private score = 0;
  private best = 0;
  private samosas = 0;
  private chaiCups = 0;
  private turbos = 0;
  private magnets = 0;
  private nearMisses = 0;
  private distanceM = 0;
  private combo = 1;
  private comboTimer = 0;
  private readonly comboDuration = 3.6;

  // Power-up timers (in seconds)
  private invincibleTimer = 0; // Kulhad Chai: temporary invincibility
  private turboTimer = 0;      // Turbo: high speed without danger
  private magnetTimer = 0;     // Magnet: auto-pull nearby samosas
  private postPowerGrace = 0;  // Brief grace period after Turbo/Chai wears off

  private hitStopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hornWaveTimer = 0;
  private crashTimer = 0;
  private crashReason: 'car' | 'cone' | 'barricade' | null = null;
  private isNewBest = false;

  // Road & Auto physics
  private roadOffset = 0;
  private baseSpeed = 5.4;
  private currentSpeed = 5.4;
  private lane = 1;
  private playerX = 0;
  private playerVx = 0;
  private playerTilt = 0;
  private nextEntityId = 1;
  private spawnTimer = 0.6;
  private wavesSincePowerUp = 0;
  private checkpointIdx = 0;

  // World entities
  private entities: RoadEntity[] = [];
  private arches: CheckpointArch[] = [];
  private props: RoadsideProp[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];

  // Title attract-mode gentle weaving
  private attractTimer = 0;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;

    try {
      this.best = Number(localStorage.getItem(BEST_SCORE_STORAGE_KEY) || 0);
      if (Number.isNaN(this.best)) this.best = 0;
    } catch {
      this.best = 0;
    }

    this.metrics = computeRoadMetrics(window.innerWidth, window.innerHeight);
    this.resize();
    this.seedRoadsideProps();
    this.playerX = getLaneCenterX(this.metrics, this.lane);
    this.pushHud(true);
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      this.update(dt, now);
      this.render();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.metrics = computeRoadMetrics(w, h);
    if (this.state === 'TITLE_MENU') {
      this.playerX = getLaneCenterX(this.metrics, this.lane);
    }
    for (const e of this.entities) {
      if (!e.magnetized) {
        e.x = getLaneCenterX(this.metrics, e.lane);
      }
    }
  }

  public startGame(): void {
    soundEngine.unlock();
    soundEngine.playHorn(0.08);
    this.state = 'PLAYING';
    this.score = 0;
    this.samosas = 0;
    this.chaiCups = 0;
    this.turbos = 0;
    this.magnets = 0;
    this.nearMisses = 0;
    this.distanceM = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.invincibleTimer = 0;
    this.turboTimer = 0;
    this.magnetTimer = 0;
    this.postPowerGrace = 0.6;
    this.hitStopTimer = 0;
    this.shakeTimer = 0;
    this.crashTimer = 0;
    this.crashReason = null;
    this.isNewBest = false;
    this.lane = 1;
    this.playerX = getLaneCenterX(this.metrics, this.lane);
    this.playerVx = 0;
    this.playerTilt = 0;
    this.baseSpeed = 5.5;
    this.currentSpeed = 5.5;
    this.spawnTimer = 0.45;
    this.wavesSincePowerUp = 0;
    this.checkpointIdx = 1;
    this.entities = [];
    this.arches = [];
    this.particles = [];
    this.floatingTexts = [];
    this.hornWaveTimer = 0.38;

    // Welcome samosa trail + first power-up quickly so players discover them early!
    const starterItems: Array<{ lane: number; y: number; type: RoadEntity['type'] }> = [
      { lane: 1, y: -60, type: 'samosa' },
      { lane: 1, y: -150, type: 'samosa' },
      { lane: 0, y: -280, type: POWERUP_POOL[Math.floor(Math.random() * POWERUP_POOL.length)] },
    ];
    for (const s of starterItems) {
      this.entities.push({
        id: this.nextEntityId++,
        lane: s.lane,
        x: getLaneCenterX(this.metrics, s.lane),
        y: s.y,
        type: s.type,
        variant: 'ambassador',
        speedFactor: 1,
        width: 44,
        height: 44,
        nearMissed: false,
        magnetized: false,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.pushHud(true);
  }

  public togglePause(): void {
    if (this.state === 'PLAYING') {
      this.state = 'PAUSED';
      this.pushHud(true);
    } else if (this.state === 'PAUSED') {
      this.state = 'PLAYING';
      this.lastTimestamp = performance.now();
      this.pushHud(true);
    }
  }

  public moveLane(dir: -1 | 1): void {
    if (this.state !== 'PLAYING') return;
    soundEngine.unlock();
    const next = Math.max(0, Math.min(LANE_COUNT - 1, this.lane + dir));
    if (next !== this.lane) {
      this.lane = next;
      soundEngine.playSteer();
      for (let i = 0; i < 4; i++) {
        this.particles.push({
          x: this.playerX - dir * 16 + (Math.random() - 0.5) * 10,
          y: this.metrics.playerY + 26,
          vx: -dir * (30 + Math.random() * 45),
          vy: 80 + Math.random() * 40,
          size: 3 + Math.random() * 3,
          life: 0.35,
          maxLife: 0.35,
          color: this.turboTimer > 0 ? 'rgba(125, 211, 252, 0.8)' : 'rgba(220, 212, 194, 0.7)',
          shape: 'circle',
          rotation: 0,
          vRot: 0,
        });
      }
    }
  }

  public honk(): void {
    soundEngine.unlock();
    soundEngine.playHorn(0.09);
    this.hornWaveTimer = 0.38;
  }

  public toggleMute(): boolean {
    const muted = soundEngine.toggleMute();
    this.pushHud(true);
    return muted;
  }

  public handleTapAt(clientX: number): void {
    if (this.state !== 'PLAYING') return;
    if (clientX < this.metrics.width / 2) {
      this.moveLane(-1);
    } else {
      this.moveLane(1);
    }
  }

  private seedRoadsideProps(): void {
    this.props = [];
    const totalHeight = this.metrics.height + 240;
    for (let y = -120; y < totalHeight; y += 118) {
      this.spawnPropPair(y);
    }
  }

  private spawnPropPair(y: number): void {
    (['left', 'right'] as const).forEach((side, idx) => {
      const r = Math.random();
      let kind: RoadsideProp['kind'] = 'tree';
      let signText: string | undefined;
      if (r < 0.24) kind = 'lamp';
      else if (r < 0.44) kind = 'palm';
      else if (r < 0.62) kind = 'gulmohar';
      else if (r < 0.8) kind = 'stall';
      else if (r < 0.9) {
        kind = 'sign';
        signText = SHOP_SIGNS[Math.floor(Math.random() * SHOP_SIGNS.length)];
      } else kind = 'tree';

      this.props.push({
        side,
        y: y + idx * 44,
        kind,
        variant: Math.floor(Math.random() * 6),
        signText,
      });
    });
  }

  private update(dt: number, now: number): void {
    this.elapsedTime += dt;

    if (this.hornWaveTimer > 0) this.hornWaveTimer = Math.max(0, this.hornWaveTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    if (this.state === 'PAUSED') return;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this.updateParticles(dt * 0.35);
      return;
    }

    if (this.state === 'GAME_OVER') {
      this.crashTimer += dt;
      this.currentSpeed = Math.max(0, this.currentSpeed - dt * 11);
      this.roadOffset += this.currentSpeed * dt * 60;
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      return;
    }

    // Smooth auto-rickshaw lane steering with spring damping and tilt
    const targetX = getLaneCenterX(this.metrics, this.lane);
    const dx = targetX - this.playerX;
    this.playerVx += (dx * 17 - this.playerVx) * Math.min(1, dt * 15);
    this.playerX += this.playerVx * dt;
    const targetTilt = Math.max(-0.24, Math.min(0.24, this.playerVx * 0.00055));
    this.playerTilt += (targetTilt - this.playerTilt) * Math.min(1, dt * 14);

    if (this.state === 'TITLE_MENU') {
      this.currentSpeed = 4.6;
      this.roadOffset += this.currentSpeed * dt * 60;
      this.attractTimer -= dt;
      if (this.attractTimer <= 0) {
        this.lane = Math.floor(Math.random() * LANE_COUNT);
        this.attractTimer = 2.0 + Math.random() * 1.8;
      }
      this.scrollProps(dt);
      this.emitExhaust(dt);
      this.updateParticles(dt);
      return;
    }

    // --- Active PLAYING loop ---
    const wasTurbo = this.turboTimer > 0;
    const wasInvincible = this.invincibleTimer > 0;

    if (this.invincibleTimer > 0) {
      this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    }
    if (this.turboTimer > 0) {
      this.turboTimer = Math.max(0, this.turboTimer - dt);
    }
    if (this.magnetTimer > 0) {
      this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    }
    if (this.postPowerGrace > 0) {
      this.postPowerGrace = Math.max(0, this.postPowerGrace - dt);
    }

    // Give a brief safety window when Turbo or Kulhad Chai finishes so ending never feels unfair
    if ((wasTurbo && this.turboTimer === 0) || (wasInvincible && this.invincibleTimer === 0)) {
      this.postPowerGrace = Math.max(this.postPowerGrace, 1.15);
    }

    // Combo decay
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.comboTimer = 0;
      }
    }

    // Speed calculation: Turbo blasts smoothly to high speed without danger!
    this.baseSpeed = 5.5 + Math.min(this.distanceM / 220, 5.2) + Math.min(this.score / 500, 1.8);
    const turboBoost = this.turboTimer > 0 ? this.baseSpeed * 0.72 + 1.5 : 0;
    this.currentSpeed += (this.baseSpeed + turboBoost - this.currentSpeed) * Math.min(1, dt * 5.2);

    const scrollPx = this.currentSpeed * dt * 68;
    this.roadOffset += scrollPx;
    this.distanceM += (scrollPx / 68) * 1.15;

    // Extra subtle score tick during Turbo speed rush
    if (this.turboTimer > 0 && Math.random() < dt * 6) {
      this.score += 1;
    }

    // Checkpoints
    const nextCp = CHECKPOINTS[this.checkpointIdx];
    if (nextCp && this.distanceM >= nextCp.distanceM) {
      this.arches.push({
        y: -80,
        label: nextCp.label,
        distanceM: nextCp.distanceM,
        passed: false,
      });
      soundEngine.playCheckpoint();
      this.checkpointIdx++;
    }

    for (let i = this.arches.length - 1; i >= 0; i--) {
      const arch = this.arches[i];
      arch.y += scrollPx;
      if (!arch.passed && arch.y > this.metrics.playerY) {
        arch.passed = true;
        this.addFloatingText(
          this.metrics.roadX + this.metrics.roadW / 2,
          this.metrics.playerY - 68,
          arch.label,
          '+25 BONUS',
          '#ffd166',
          1.05
        );
        this.score += 25;
      }
      if (arch.y > this.metrics.height + 140) {
        this.arches.splice(i, 1);
      }
    }

    // Spawn balanced, always-fair rows
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWave();
      const basePace = Math.max(0.46, 0.96 - (this.baseSpeed - 5.5) * 0.068);
      const paceFactor = this.turboTimer > 0 ? basePace * 0.65 : basePace;
      this.spawnTimer = paceFactor * (0.85 + Math.random() * 0.35);
    }

    this.scrollProps(dt);
    this.emitExhaust(dt);

    const px = this.playerX;
    const py = this.metrics.playerY;
    const playerHalfW = 19;
    const playerHalfH = 31;
    const isProtected = this.invincibleTimer > 0 || this.turboTimer > 0;
    const isMagnetActive = this.magnetTimer > 0;

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      const entityMove = e.type === 'car' ? scrollPx * e.speedFactor : scrollPx;

      // Magnet pulls nearby samosas smoothly from any lane straight to the auto-rickshaw!
      if (e.type === 'samosa' && isMagnetActive) {
        const dxToPlayer = px - e.x;
        const dyToPlayer = py - e.y;
        const dist = Math.hypot(dxToPlayer, dyToPlayer);
        if (dist < 320 && e.y > -30 && e.y < py + 110) {
          e.magnetized = true;
        }
      }

      if (e.magnetized) {
        const pullSpeed = 520 + this.currentSpeed * 28;
        const dxToPlayer = px - e.x;
        const dyToPlayer = py - e.y;
        const dist = Math.max(1, Math.hypot(dxToPlayer, dyToPlayer));
        e.x += (dxToPlayer / dist) * pullSpeed * dt;
        e.y += (dyToPlayer / dist) * pullSpeed * dt;
      } else {
        e.y += entityMove;
        e.x = getLaneCenterX(this.metrics, e.lane);
      }

      const halfW = e.width / 2;
      const halfH = e.height / 2;
      const isCollectible =
        e.type === 'samosa' || e.type === 'chai' || e.type === 'turbo' || e.type === 'magnet';

      if (isCollectible) {
        const pickupHit =
          Math.abs(e.x - px) < playerHalfW + halfW + (e.magnetized ? 18 : 12) &&
          Math.abs(e.y - py) < playerHalfH + halfH + 14;
        if (pickupHit) {
          this.handlePickup(e);
          this.entities.splice(i, 1);
          continue;
        }
      } else {
        const hitX = Math.abs(e.x - px) < playerHalfW + halfW - (e.type === 'car' ? 6 : 2);
        const hitY = Math.abs(e.y - py) < playerHalfH + halfH - (e.type === 'car' ? 8 : 2);

        if (hitX && hitY) {
          if (isProtected) {
            // Smash right through danger with Kulhad Chai or Turbo!
            const isTurboHit = this.turboTimer > 0;
            const bonus = isTurboHit ? 20 : 15;
            this.score += bonus;
            this.shakeTimer = 0.14;
            this.shakeIntensity = 5;
            soundEngine.playSmash();
            this.spawnBurst(
              e.x,
              e.y,
              isTurboHit ? '#38bdf8' : '#ffd166',
              14,
              'spark'
            );
            this.spawnBurst(e.x, e.y, '#e2e8f0', 6, 'steam');
            this.addFloatingText(
              e.x,
              e.y - 16,
              `+${bonus}`,
              isTurboHit ? 'TURBO SMASH!' : 'CHAI POWER!',
              isTurboHit ? '#7dd3fc' : '#ffd166',
              1.05
            );
            this.entities.splice(i, 1);
            continue;
          }

          if (this.postPowerGrace > 0) {
            continue;
          }

          this.triggerCrash(e);
          return;
        }

        // Near-miss bonus check
        if (!e.nearMissed && e.y > py + 28) {
          const laneDiff = Math.abs(e.lane - this.lane);
          if (laneDiff === 1 && Math.abs(e.x - px) < this.metrics.laneW * 1.18) {
            e.nearMissed = true;
            this.nearMisses++;
            this.score += 5;
            soundEngine.playNearMiss();
            this.shakeTimer = 0.1;
            this.shakeIntensity = 2.5;
            this.addFloatingText(
              px + (e.x > px ? 28 : -28),
              py - 18,
              '+5',
              'CLOSE!',
              '#fef08a',
              0.88
            );
            this.spawnBurst((px + e.x) / 2, py, '#ffe599', 6, 'spark');
          }
        }
      }

      if (e.y > this.metrics.height + 120) {
        this.entities.splice(i, 1);
      }
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    if (now - this.lastHudPush > 80) {
      this.pushHud(false);
      this.lastHudPush = now;
    }
  }

  private scrollProps(dt: number): void {
    const scrollPx = this.currentSpeed * dt * 68;
    for (let i = this.props.length - 1; i >= 0; i--) {
      this.props[i].y += scrollPx;
      if (this.props[i].y > this.metrics.height + 140) {
        this.props.splice(i, 1);
      }
    }
    const minY = this.props.reduce((min, p) => Math.min(min, p.y), this.metrics.height);
    if (minY > -40) {
      this.spawnPropPair(minY - 122);
    }
  }

  private spawnWave(): void {
    const lanes = [0, 1, 2];
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const hardChance = Math.min(0.44, 0.16 + this.distanceM / 1800);
    const obstacleCount = Math.random() < hardChance ? 2 : 1;
    const chosenObstacleLanes = lanes.slice(0, obstacleCount);
    const safeLane = lanes[obstacleCount];

    for (const lane of chosenObstacleLanes) {
      const tooClose = this.entities.some(
        (e) => e.lane === lane && e.y < 90 && e.y > -170
      );
      if (tooClose) continue;

      const r = Math.random();
      if (r < 0.62) {
        const variant = VEHICLE_VARIANTS[Math.floor(Math.random() * VEHICLE_VARIANTS.length)];
        this.entities.push({
          id: this.nextEntityId++,
          lane,
          x: getLaneCenterX(this.metrics, lane),
          y: -95 - Math.random() * 35,
          type: 'car',
          variant,
          speedFactor: variant === 'tempo' ? 0.68 : 0.72 + Math.random() * 0.14,
          width: variant === 'tempo' ? 54 : 48,
          height: variant === 'tempo' ? 98 : 82,
          nearMissed: false,
          magnetized: false,
          phase: Math.random() * Math.PI * 2,
        });
      } else if (r < 0.82) {
        this.entities.push({
          id: this.nextEntityId++,
          lane,
          x: getLaneCenterX(this.metrics, lane),
          y: -60,
          type: 'barricade',
          variant: 'ambassador',
          speedFactor: 1,
          width: Math.min(this.metrics.laneW * 0.68, 76),
          height: 24,
          nearMissed: false,
          magnetized: false,
          phase: 0,
        });
      } else {
        this.entities.push({
          id: this.nextEntityId++,
          lane,
          x: getLaneCenterX(this.metrics, lane),
          y: -50,
          type: 'cone',
          variant: 'ambassador',
          speedFactor: 1,
          width: 30,
          height: 30,
          nearMissed: false,
          magnetized: false,
          phase: 0,
        });
      }
    }

    // Decide whether to spawn a power-up (roughly every 4-7 waves, never too dry!)
    this.wavesSincePowerUp++;
    const spawnPowerUp =
      this.wavesSincePowerUp >= 8 ||
      (this.wavesSincePowerUp >= 4 && Math.random() < 0.28);

    const tooCloseSafe = this.entities.some(
      (e) => e.lane === safeLane && e.y < 30 && e.y > -120
    );

    if (!tooCloseSafe) {
      if (spawnPowerUp) {
        this.wavesSincePowerUp = 0;
        const pType = POWERUP_POOL[Math.floor(Math.random() * POWERUP_POOL.length)];
        this.entities.push({
          id: this.nextEntityId++,
          lane: safeLane,
          x: getLaneCenterX(this.metrics, safeLane),
          y: -68,
          type: pType,
          variant: 'ambassador',
          speedFactor: 1,
          width: 44,
          height: 44,
          nearMissed: false,
          magnetized: false,
          phase: Math.random() * Math.PI * 2,
        });
      } else if (Math.random() < 0.88) {
        // Spawn a single samosa, or occasionally a juicy row of 2-3 when Magnet is active!
        const chainCount = this.magnetTimer > 0 && Math.random() < 0.55 ? 2 : 1;
        for (let c = 0; c < chainCount; c++) {
          this.entities.push({
            id: this.nextEntityId++,
            lane: safeLane,
            x: getLaneCenterX(this.metrics, safeLane),
            y: -62 - c * 68,
            type: 'samosa',
            variant: 'ambassador',
            speedFactor: 1,
            width: 38,
            height: 38,
            nearMissed: false,
            magnetized: false,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
    }
  }

  private handlePickup(e: RoadEntity): void {
    const px = this.playerX;
    const py = this.metrics.playerY;

    if (e.type === 'samosa') {
      this.samosas++;
      this.combo = Math.min(5, this.comboTimer > 0 ? this.combo + 1 : 1);
      this.comboTimer = this.comboDuration;
      const pts = 10 * this.combo;
      this.score += pts;
      soundEngine.playSamosa(this.combo);
      this.spawnBurst(e.x, e.y, '#f5b318', 10, 'crumb');
      this.addFloatingText(
        e.x,
        e.y - 12,
        `+${pts}`,
        this.combo > 1 ? `x${this.combo} GARAM!` : undefined,
        '#ffd166',
        this.combo > 1 ? 1.14 : 1.0
      );
    } else if (e.type === 'chai') {
      this.chaiCups++;
      this.score += 30;
      this.invincibleTimer = POWERUP_DURATIONS.chai;
      soundEngine.playChai();
      this.spawnBurst(e.x, e.y, '#ffd166', 14, 'spark');
      this.spawnBurst(e.x, e.y, '#fff5e0', 10, 'steam');
      this.addFloatingText(px, py - 54, 'KULHAD CHAI!', 'Invincible · 6s', '#ffd166', 1.22);
    } else if (e.type === 'turbo') {
      this.turbos++;
      this.score += 35;
      this.turboTimer = POWERUP_DURATIONS.turbo;
      this.shakeTimer = 0.22;
      this.shakeIntensity = 5;
      soundEngine.playTurbo();
      this.spawnBurst(e.x, e.y, '#38bdf8', 18, 'spark');
      this.addFloatingText(px, py - 54, 'TURBO ON!', 'Speed & Safe · 5s', '#7dd3fc', 1.24);
    } else if (e.type === 'magnet') {
      this.magnets++;
      this.score += 25;
      this.magnetTimer = POWERUP_DURATIONS.magnet;
      soundEngine.playMagnet();
      this.spawnBurst(e.x, e.y, '#f472b6', 16, 'spark');
      this.addFloatingText(px, py - 54, 'MAGNET ON!', 'Auto-pull samose · 7s', '#f9a8d4', 1.2);
    }

    this.pushHud(true);
  }

  private triggerCrash(e: RoadEntity): void {
    this.state = 'GAME_OVER';
    this.crashTimer = 0.01;
    this.crashReason =
      e.type === 'car' || e.type === 'cone' || e.type === 'barricade' ? e.type : 'car';
    this.hitStopTimer = 0.085;
    this.shakeTimer = 0.4;
    this.shakeIntensity = 12;
    this.combo = 1;
    this.comboTimer = 0;
    this.invincibleTimer = 0;
    this.turboTimer = 0;
    this.magnetTimer = 0;

    soundEngine.playCrash();
    this.spawnBurst(this.playerX, this.metrics.playerY - 12, '#ff595e', 16, 'spark');
    this.spawnBurst(this.playerX, this.metrics.playerY - 10, '#f5b318', 12, 'crumb');
    this.spawnBurst(this.playerX, this.metrics.playerY - 16, '#e5e7eb', 10, 'steam');

    if (this.score > this.best) {
      this.best = this.score;
      this.isNewBest = true;
      try {
        localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(this.best));
      } catch {
        // Ignore storage errors
      }
      setTimeout(() => soundEngine.playNewBest(), 260);
    } else {
      this.isNewBest = false;
    }

    this.pushHud(true);
  }

  private emitExhaust(dt: number): void {
    const rate = this.turboTimer > 0 ? 42 : this.invincibleTimer > 0 ? 22 : 14;
    if (Math.random() > dt * rate) return;
    this.particles.push({
      x: this.playerX + (Math.random() - 0.5) * 18,
      y: this.metrics.playerY + 34,
      vx: (Math.random() - 0.5) * 20,
      vy: 60 + this.currentSpeed * 12,
      size: this.turboTimer > 0 ? 4.5 + Math.random() * 3.2 : 3 + Math.random() * 2.5,
      life: 0.4,
      maxLife: 0.4,
      color:
        this.turboTimer > 0
          ? 'rgba(56, 189, 248, 0.85)'
          : this.invincibleTimer > 0
          ? 'rgba(255, 214, 102, 0.72)'
          : 'rgba(235, 232, 224, 0.48)',
      shape: this.turboTimer > 0 ? 'spark' : 'steam',
      rotation: 0,
      vRot: 0,
    });
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    shape: Particle['shape']
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 70 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: shape === 'crumb' ? 4 + Math.random() * 4 : 3 + Math.random() * 3.5,
        life: 0.45 + Math.random() * 0.28,
        maxLife: 0.72,
        color,
        shape,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
      });
    }
  }

  private addFloatingText(
    x: number,
    y: number,
    text: string,
    subText: string | undefined,
    color: string,
    scale: number
  ): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -58,
      text,
      subText,
      color,
      life: 0.95,
      maxLife: 0.95,
      scale,
    });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.95;
      p.vy *= 0.95;
      p.rotation += p.vRot * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
    }
  }

  private render(): void {
    const duskCycle = (Math.sin(this.distanceM / 340 - Math.PI / 2) + 1) * 0.5;
    const duskFactor = this.state === 'TITLE_MENU' ? 0.25 : duskCycle * 0.85;
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;
    const bounce =
      this.state === 'GAME_OVER'
        ? 0
        : Math.sin(this.elapsedTime * (16 + this.currentSpeed)) *
          (this.turboTimer > 0 ? 1.8 : 1.15);

    renderFrame(this.ctx, {
      metrics: this.metrics,
      roadOffset: this.roadOffset,
      time: this.elapsedTime,
      duskFactor,
      playerX: this.playerX,
      playerY: this.metrics.playerY,
      playerTilt: this.playerTilt,
      playerBounce: bounce,
      playerInvuln: this.postPowerGrace,
      invincibleTimer: this.invincibleTimer,
      turboTimer: this.turboTimer,
      magnetTimer: this.magnetTimer,
      crashTimer: this.crashTimer,
      shakeX,
      shakeY,
      speedRatio: Math.min(1, Math.max(0, (this.currentSpeed - 5.5) / 8)),
      props: this.props,
      entities: this.entities,
      arches: this.arches,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      hornWaveTimer: this.hornWaveTimer,
    });
  }

  private getCurrentCheckpointLabel(): string {
    let label = CHECKPOINTS[0].label;
    for (const cp of CHECKPOINTS) {
      if (this.distanceM >= cp.distanceM) label = cp.label;
    }
    return label;
  }

  private pushHud(force: boolean): void {
    if (!force && this.state === 'TITLE_MENU') return;
    this.onHudUpdate({
      state: this.state,
      score: this.score,
      best: this.best,
      samosas: this.samosas,
      chaiCups: this.chaiCups,
      turbos: this.turbos,
      magnets: this.magnets,
      distanceM: Math.floor(this.distanceM),
      combo: this.combo,
      comboTimer: this.combo > 1 ? Math.max(0, this.comboTimer / this.comboDuration) : 0,
      speedKmh: Math.round(this.currentSpeed * 6.8),
      invincibleRatio: this.invincibleTimer / POWERUP_DURATIONS.chai,
      invincibleSec: Math.ceil(this.invincibleTimer),
      turboRatio: this.turboTimer / POWERUP_DURATIONS.turbo,
      turboSec: Math.ceil(this.turboTimer),
      magnetRatio: this.magnetTimer / POWERUP_DURATIONS.magnet,
      magnetSec: Math.ceil(this.magnetTimer),
      nearMisses: this.nearMisses,
      checkpoint: this.getCurrentCheckpointLabel(),
      isNewBest: this.isNewBest,
      crashReason: this.crashReason,
      muted: soundEngine.isMuted(),
    });
  }
}
