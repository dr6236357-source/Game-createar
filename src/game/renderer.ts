import {
  CheckpointArch,
  FloatingText,
  LANE_COUNT,
  Particle,
  RoadEntity,
  RoadsideProp,
  VehicleVariant,
} from './types';

export interface RoadMetrics {
  width: number;
  height: number;
  roadX: number;
  roadW: number;
  laneW: number;
  playerY: number;
  shoulderW: number;
}

export interface RenderState {
  metrics: RoadMetrics;
  roadOffset: number;
  time: number;
  duskFactor: number; // 0 = golden afternoon, 1 = evening streetlamps
  playerX: number;
  playerY: number;
  playerTilt: number;
  playerBounce: number;
  playerInvuln: number;
  invincibleTimer: number; // Kulhad Chai active
  turboTimer: number;      // Turbo boost active
  magnetTimer: number;     // Magnet pull active
  crashTimer: number;
  shakeX: number;
  shakeY: number;
  speedRatio: number;
  props: RoadsideProp[];
  entities: RoadEntity[];
  arches: CheckpointArch[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  hornWaveTimer: number;
}

export function computeRoadMetrics(width: number, height: number): RoadMetrics {
  const maxRoadW = Math.min(width * 0.78, 520);
  const minRoadW = Math.min(width * 0.92, 340);
  const roadW = Math.max(minRoadW, maxRoadW);
  const roadX = (width - roadW) / 2;
  const laneW = roadW / LANE_COUNT;
  const playerY = height * 0.79;
  const shoulderW = Math.max(0, roadX);
  return { width, height, roadX, roadW, laneW, playerY, shoulderW };
}

export function getLaneCenterX(metrics: RoadMetrics, lane: number): number {
  return metrics.roadX + metrics.laneW * (lane + 0.5);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(c1: [number, number, number], c2: [number, number, number], t: number): string {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r},${g},${b})`;
}

export function renderFrame(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const { metrics, duskFactor, shakeX, shakeY } = state;
  const { width, height, roadX, roadW, laneW } = metrics;
  const isTurbo = state.turboTimer > 0;
  const isChaiInvincible = state.invincibleTimer > 0;
  const isMagnet = state.magnetTimer > 0;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // 1. Lush warm ground / street shoulder base
  const groundColor = lerpRgb([36, 76, 62], [20, 42, 40], duskFactor);
  ctx.fillStyle = groundColor;
  ctx.fillRect(-16, -16, width + 32, height + 32);

  // Earthen verge bands
  const vergeWidth = Math.min(44, Math.max(18, metrics.shoulderW * 0.45));
  const vergeColor = lerpRgb([148, 108, 72], [82, 58, 44], duskFactor);
  ctx.fillStyle = vergeColor;
  ctx.fillRect(roadX - vergeWidth, 0, vergeWidth, height);
  ctx.fillRect(roadX + roadW, 0, vergeWidth, height);

  // Sidewalk tile seams
  ctx.strokeStyle = `rgba(255, 240, 200, ${lerp(0.14, 0.08, duskFactor)})`;
  ctx.lineWidth = 1.5;
  const tileSpacing = 56;
  const tileStart = state.roadOffset % tileSpacing;
  ctx.beginPath();
  for (let y = tileStart - tileSpacing; y < height + tileSpacing; y += tileSpacing) {
    ctx.moveTo(roadX - vergeWidth, y);
    ctx.lineTo(roadX, y);
    ctx.moveTo(roadX + roadW, y);
    ctx.lineTo(roadX + roadW + vergeWidth, y);
  }
  ctx.stroke();

  if (metrics.shoulderW > 50) {
    ctx.fillStyle = `rgba(18, 42, 36, ${lerp(0.28, 0.45, duskFactor)})`;
    const patchSpacing = 120;
    const pStart = (state.roadOffset * 0.95) % patchSpacing;
    for (let y = pStart - patchSpacing; y < height + patchSpacing; y += patchSpacing) {
      ctx.fillRect(0, y, Math.max(0, roadX - vergeWidth), 2);
      ctx.fillRect(roadX + roadW + vergeWidth, y + 60, width - (roadX + roadW + vergeWidth), 2);
    }
  }

  // 2. Asphalt road surface
  const asphaltBase = lerpRgb([53, 58, 66], [34, 38, 47], duskFactor);
  const asphaltEdge = lerpRgb([40, 44, 51], [24, 28, 36], duskFactor);
  const roadGrad = ctx.createLinearGradient(roadX, 0, roadX + roadW, 0);
  roadGrad.addColorStop(0, asphaltEdge);
  roadGrad.addColorStop(0.12, asphaltBase);
  roadGrad.addColorStop(0.5, lerpRgb([60, 65, 74], [39, 44, 54], duskFactor));
  roadGrad.addColorStop(0.88, asphaltBase);
  roadGrad.addColorStop(1, asphaltEdge);
  ctx.fillStyle = roadGrad;
  ctx.fillRect(roadX, -16, roadW, height + 32);

  // Subtle worn tire track grooves per lane
  ctx.fillStyle = `rgba(0, 0, 0, ${lerp(0.09, 0.14, duskFactor)})`;
  for (let i = 0; i < LANE_COUNT; i++) {
    const cx = roadX + laneW * (i + 0.5);
    ctx.fillRect(cx - laneW * 0.22, 0, laneW * 0.1, height);
    ctx.fillRect(cx + laneW * 0.12, 0, laneW * 0.1, height);
  }

  // Scrolling road speckles
  const speckleSpacing = 96;
  const sOffset = state.roadOffset % speckleSpacing;
  ctx.fillStyle = `rgba(255, 248, 224, ${lerp(0.045, 0.03, duskFactor)})`;
  for (let i = 0; i < Math.ceil(height / speckleSpacing) + 2; i++) {
    const y = i * speckleSpacing + sOffset - speckleSpacing;
    ctx.fillRect(roadX + roadW * 0.18, y + 18, 3, 2);
    ctx.fillRect(roadX + roadW * 0.72, y + 54, 4, 2);
    ctx.fillRect(roadX + roadW * 0.44, y + 76, 3, 3);
  }

  // 3. Classic Indian yellow-and-black painted curb stones
  const curbW = 9;
  const curbSeg = 34;
  const curbOffset = state.roadOffset % (curbSeg * 2);
  for (let y = curbOffset - curbSeg * 2; y < height + curbSeg * 2; y += curbSeg) {
    const isYellow = Math.floor((y - curbOffset + 1000 * curbSeg) / curbSeg) % 2 === 0;
    ctx.fillStyle = isYellow
      ? lerpRgb([242, 188, 52], [202, 152, 42], duskFactor)
      : lerpRgb([28, 31, 36], [18, 20, 24], duskFactor);
    ctx.fillRect(roadX - curbW + 1, y, curbW, curbSeg);
    ctx.fillRect(roadX + roadW - 1, y, curbW, curbSeg);
  }

  // Shoulder chalk line
  ctx.fillStyle = `rgba(244, 232, 193, ${lerp(0.68, 0.55, duskFactor)})`;
  ctx.fillRect(roadX + 8, 0, 3.5, height);
  ctx.fillRect(roadX + roadW - 11.5, 0, 3.5, height);

  // Dashed lane dividers
  ctx.strokeStyle = `rgba(244, 238, 218, ${lerp(0.68, 0.58, duskFactor)})`;
  ctx.lineWidth = 3.5;
  ctx.setLineDash([30, 34]);
  ctx.lineDashOffset = -(state.roadOffset % 64);
  ctx.beginPath();
  for (let l = 1; l < LANE_COUNT; l++) {
    const lx = roadX + l * laneW;
    ctx.moveTo(lx, -20);
    ctx.lineTo(lx, height + 20);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // High-speed streak lines along road during fast driving or Turbo boost
  if (state.speedRatio > 0.42 || isTurbo) {
    const count = isTurbo ? 10 : 4;
    const alpha = isTurbo ? 0.48 : (state.speedRatio - 0.42) * 0.34;
    ctx.strokeStyle = isTurbo
      ? `rgba(125, 235, 255, ${alpha})`
      : `rgba(255, 248, 225, ${alpha})`;
    ctx.lineWidth = isTurbo ? 2.6 : 1.5;
    const lineSeg = isTurbo ? 110 : 140;
    const lo = (state.roadOffset * (isTurbo ? 3.2 : 2.1)) % lineSeg;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const sideX = i % 2 === 0 ? roadX + 16 + (i * 11) % 36 : roadX + roadW - 16 - (i * 13) % 36;
      const offsetShift = (i * 47) % lineSeg;
      for (let y = lo + offsetShift - lineSeg * 2; y < height + lineSeg; y += lineSeg) {
        ctx.moveTo(sideX, y);
        ctx.lineTo(sideX, y + (isTurbo ? 68 : 34));
      }
    }
    ctx.stroke();
  }

  // 4. Checkpoint arch shadows
  for (const arch of state.arches) {
    if (arch.y > -120 && arch.y < height + 120) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.fillRect(roadX, arch.y + 18, roadW, 18);
    }
  }

  // 5. Magnet tether beams behind samosas being pulled in
  if (isMagnet) {
    ctx.save();
    for (const e of state.entities) {
      if (e.type === 'samosa' && e.magnetized) {
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -state.time * 90;
        ctx.beginPath();
        ctx.moveTo(state.playerX, state.playerY);
        ctx.lineTo(e.x, e.y);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 6. Road Entities
  const sorted = [...state.entities].sort((a, b) => a.y - b.y);
  for (const e of sorted) {
    if (e.y < -120 || e.y > height + 120) continue;
    switch (e.type) {
      case 'samosa':
        drawSamosa(ctx, e.x, e.y, state.time + e.phase, e.magnetized);
        break;
      case 'chai':
        drawKulhadChai(ctx, e.x, e.y, state.time + e.phase);
        break;
      case 'turbo':
        drawTurboCanister(ctx, e.x, e.y, state.time + e.phase);
        break;
      case 'magnet':
        drawMagnetItem(ctx, e.x, e.y, state.time + e.phase);
        break;
      case 'cone':
        drawTrafficCone(ctx, e.x, e.y);
        break;
      case 'barricade':
        drawBarricade(ctx, e.x, e.y, Math.min(laneW * 0.72, 86));
        break;
      case 'car':
        drawTrafficVehicle(ctx, e.x, e.y, e.variant, duskFactor, state.time + e.phase);
        break;
    }
  }

  // 7. Player headlight cone
  drawHeadlightBeam(ctx, state.playerX, state.playerY, state.playerTilt, duskFactor, isTurbo, isChaiInvincible);

  // Horn ripple wave
  if (state.hornWaveTimer > 0) {
    const progress = 1 - state.hornWaveTimer / 0.38;
    const radius = 34 + progress * 75;
    ctx.save();
    ctx.translate(state.playerX, state.playerY - 30);
    ctx.strokeStyle = `rgba(255, 224, 122, ${(1 - progress) * 0.75})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
    ctx.restore();
  }

  // 8. Active Magnet field rings drawn behind auto-rickshaw
  if (isMagnet) {
    drawMagnetField(ctx, state.playerX, state.playerY, state.time, state.magnetTimer);
  }

  // 9. Player Auto-Rickshaw with power-up auras
  drawAutoRickshaw(
    ctx,
    state.playerX,
    state.playerY + state.playerBounce,
    state.playerTilt,
    state.time,
    isChaiInvincible,
    state.invincibleTimer,
    isTurbo,
    state.turboTimer,
    state.playerInvuln > 0 && !isChaiInvincible && !isTurbo && Math.floor(state.time * 18) % 2 === 0,
    state.crashTimer > 0
  );

  // 10. Roadside props
  for (const prop of state.props) {
    if (prop.y < -140 || prop.y > height + 140) continue;
    drawRoadsideProp(ctx, prop, metrics, duskFactor, state.time);
  }

  // 11. Checkpoint overhead banner arches
  for (const arch of state.arches) {
    if (arch.y > -120 && arch.y < height + 120) {
      drawCheckpointArch(ctx, roadX, roadW, arch.y, arch.label, duskFactor);
    }
  }

  // 12. Particles
  for (const p of state.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.fillStyle = p.color;
    if (p.shape === 'crumb') {
      ctx.beginPath();
      ctx.moveTo(0, -p.size);
      ctx.lineTo(p.size * 0.9, p.size * 0.7);
      ctx.lineTo(-p.size * 0.85, p.size * 0.55);
      ctx.closePath();
      ctx.fill();
    } else if (p.shape === 'spark') {
      ctx.fillRect(-p.size * 1.4, -1.5, p.size * 2.8, 3);
    } else if (p.shape === 'steam') {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (1.2 + (1 - alpha) * 0.9), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 13. Subtle warm evening vignette + turbo edge rush
  if (duskFactor > 0.02) {
    ctx.fillStyle = `rgba(18, 22, 42, ${duskFactor * 0.22})`;
    ctx.fillRect(-16, -16, width + 32, height + 32);
  }
  const topGlow = ctx.createLinearGradient(0, 0, 0, height * 0.26);
  topGlow.addColorStop(
    0,
    isTurbo
      ? 'rgba(56, 189, 248, 0.2)'
      : `rgba(255, 198, 92, ${lerp(0.14, 0.05, duskFactor)})`
  );
  topGlow.addColorStop(1, 'rgba(255, 198, 92, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height * 0.26);

  // 14. Floating score callouts
  for (const ft of state.floatingTexts) {
    const t = ft.life / ft.maxLife;
    const alpha = t < 0.25 ? t / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(ft.x, ft.y);
    ctx.scale(ft.scale, ft.scale);
    ctx.font = '800 20px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10, 20, 24, 0.85)';
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, 0, 0);
    if (ft.subText) {
      ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.strokeText(ft.subText, 0, 17);
      ctx.fillStyle = '#faf3e0';
      ctx.fillText(ft.subText, 0, 17);
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawMagnetField(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  magnetTimer: number
): void {
  const fading = magnetTimer < 1.2 && Math.floor(time * 12) % 2 === 0;
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 3; i++) {
    const wave = (time * 1.35 + i * 0.33) % 1;
    const radius = 140 * (1 - wave) + 28;
    const alpha = Math.sin(wave * Math.PI) * (fading ? 0.22 : 0.42);
    ctx.strokeStyle = `rgba(244, 114, 182, ${alpha})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeadlightBeam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tilt: number,
  duskFactor: number,
  isTurbo: boolean,
  isChai: boolean
): void {
  const intensity = lerp(0.14, 0.42, duskFactor) + (isTurbo || isChai ? 0.16 : 0);
  ctx.save();
  ctx.translate(x, y - 34);
  ctx.rotate(tilt);

  const grad = ctx.createLinearGradient(0, 0, 0, isTurbo ? -200 : -145);
  if (isTurbo) {
    grad.addColorStop(0, `rgba(125, 235, 255, ${intensity + 0.12})`);
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  } else {
    grad.addColorStop(0, `rgba(255, 236, 168, ${intensity})`);
    grad.addColorStop(1, 'rgba(255, 236, 168, 0)');
  }
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.lineTo(isTurbo ? -60 : -48, isTurbo ? -200 : -145);
  ctx.lineTo(isTurbo ? 60 : 48, isTurbo ? -200 : -145);
  ctx.lineTo(20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawAutoRickshaw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tilt: number,
  time: number,
  isChaiInvincible: boolean,
  invincibleTimer: number,
  isTurbo: boolean,
  turboTimer: number,
  blinkHide: boolean,
  crashed: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  if (blinkHide) {
    ctx.globalAlpha = 0.45;
  }

  // Turbo twin thruster flames behind rear bumper!
  if (isTurbo) {
    const flameLen = 34 + Math.sin(time * 45) * 14;
    for (const fx of [-13, 13]) {
      const fGrad = ctx.createLinearGradient(fx, 32, fx, 32 + flameLen);
      fGrad.addColorStop(0, '#fff7ed');
      fGrad.addColorStop(0.32, '#38bdf8');
      fGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.moveTo(fx - 7, 32);
      ctx.lineTo(fx, 32 + flameLen);
      ctx.lineTo(fx + 7, 32);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Grounded contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.roundRect(-27, -33, 54, 72, 16);
  ctx.fill();

  // Rear wheels
  ctx.fillStyle = '#14191e';
  ctx.beginPath();
  ctx.roundRect(-28, 12, 8, 20, 3);
  ctx.roundRect(20, 12, 8, 20, 3);
  ctx.roundRect(-5, -42, 10, 16, 4);
  ctx.fill();

  // Side mirrors
  ctx.strokeStyle = '#243036';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-21, -24);
  ctx.lineTo(-30, -28);
  ctx.moveTo(21, -24);
  ctx.lineTo(30, -28);
  ctx.stroke();
  ctx.fillStyle = '#d7e5e8';
  ctx.fillRect(-33, -31, 6, 5);
  ctx.fillRect(27, -31, 6, 5);

  // Green lower body chassis
  ctx.fillStyle = '#138a52';
  ctx.beginPath();
  ctx.moveTo(-22, 32);
  ctx.lineTo(-24, -10);
  ctx.quadraticCurveTo(-24, -34, 0, -37);
  ctx.quadraticCurveTo(24, -34, 24, -10);
  ctx.lineTo(22, 32);
  ctx.quadraticCurveTo(0, 36, -22, 32);
  ctx.closePath();
  ctx.fill();

  // Turmeric-yellow front nose
  ctx.fillStyle = '#f5b318';
  ctx.beginPath();
  ctx.moveTo(-23, -10);
  ctx.quadraticCurveTo(-23, -33, 0, -36);
  ctx.quadraticCurveTo(23, -33, 23, -10);
  ctx.lineTo(19, -2);
  ctx.lineTo(-19, -2);
  ctx.closePath();
  ctx.fill();

  // Front mudguard cap
  ctx.fillStyle = '#f5b318';
  ctx.beginPath();
  ctx.roundRect(-7, -41, 14, 11, 5);
  ctx.fill();

  // Front windshield glass
  ctx.fillStyle = '#7ad1d9';
  ctx.beginPath();
  ctx.moveTo(-18, -14);
  ctx.quadraticCurveTo(0, -29, 18, -14);
  ctx.lineTo(16, -6);
  ctx.quadraticCurveTo(0, -14, -16, -6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1f2b2e';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Windshield highlight streak
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, -18);
  ctx.lineTo(-3, -10);
  ctx.stroke();

  // Wiper blade
  ctx.strokeStyle = '#1a2224';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(8, -19);
  ctx.stroke();

  // Headlights
  ctx.fillStyle = isTurbo ? '#e0f7ff' : '#fff3b8';
  ctx.beginPath();
  ctx.arc(-15, -27, 4.2, 0, Math.PI * 2);
  ctx.arc(15, -27, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isTurbo ? '#0284c7' : '#a87000';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Black rexine arched canopy roof
  const canopyGrad = ctx.createLinearGradient(-23, 0, 23, 0);
  canopyGrad.addColorStop(0, '#171c20');
  canopyGrad.addColorStop(0.5, '#2b333a');
  canopyGrad.addColorStop(1, '#14191c');
  ctx.fillStyle = canopyGrad;
  ctx.beginPath();
  ctx.roundRect(-22, -6, 44, 37, [8, 8, 12, 12]);
  ctx.fill();

  // Canopy rib seams
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-20, 7);
  ctx.lineTo(20, 7);
  ctx.moveTo(-20, 19);
  ctx.lineTo(20, 19);
  ctx.stroke();

  // Yellow canopy front stripe
  ctx.fillStyle = '#f5b318';
  ctx.fillRect(-20, -6, 40, 4);

  // Rear yellow bumper & tail lights
  ctx.fillStyle = '#f5b318';
  ctx.beginPath();
  ctx.roundRect(-20, 29, 40, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.fillRect(-17, 30, 7, 4.5);
  ctx.fillRect(10, 30, 7, 4.5);

  // Tiny rear plate
  ctx.fillStyle = '#1d272b';
  ctx.font = '800 6.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHAI', 0, 32.8);

  // Marigold garland swaying on front bumper
  const sway = Math.sin(time * 9 + tilt * 6) * 1.8;
  ctx.fillStyle = '#ff7b00';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(i * 4.5 + sway * 0.35, -31 + Math.abs(i) * 1.2, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(sway * 0.4, -30.5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // --- Kulhad Chai Invincibility Golden Dome ---
  if (isChaiInvincible) {
    const warnBlink = invincibleTimer < 1.3 && Math.floor(time * 14) % 2 === 0;
    ctx.save();
    ctx.globalAlpha = warnBlink ? 0.35 : 0.92;
    const pulse = 1 + Math.sin(time * 10) * 0.04;
    ctx.scale(pulse, pulse);
    const dome = ctx.createRadialGradient(0, -2, 16, 0, -2, 54);
    dome.addColorStop(0, 'rgba(255, 214, 102, 0.06)');
    dome.addColorStop(0.75, 'rgba(245, 166, 35, 0.24)');
    dome.addColorStop(1, 'rgba(245, 166, 35, 0)');
    ctx.fillStyle = dome;
    ctx.beginPath();
    ctx.ellipse(0, -2, 42, 52, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 8]);
    ctx.lineDashOffset = -time * 55;
    ctx.beginPath();
    ctx.ellipse(0, -2, 38, 49, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // --- Turbo Speed Aerodynamic Shield Nose Cone ---
  if (isTurbo) {
    const warnBlink = turboTimer < 1.1 && Math.floor(time * 16) % 2 === 0;
    ctx.save();
    ctx.globalAlpha = warnBlink ? 0.4 : 0.92;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-36, 10);
    ctx.quadraticCurveTo(-30, -48, 0, -58);
    ctx.quadraticCurveTo(30, -48, 36, 10);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-29, 4);
    ctx.quadraticCurveTo(-24, -42, 0, -50);
    ctx.quadraticCurveTo(24, -42, 29, 4);
    ctx.stroke();
    ctx.restore();
  }

  // Crash X overlay
  if (crashed) {
    ctx.strokeStyle = '#ff595e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-18, -32);
    ctx.lineTo(18, 4);
    ctx.moveTo(18, -32);
    ctx.lineTo(-18, 4);
    ctx.stroke();
  }

  ctx.restore();
}

function drawTrafficVehicle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  variant: VehicleVariant,
  duskFactor: number,
  phase: number
): void {
  ctx.save();
  ctx.translate(x, y);

  const styles: Record<
    VehicleVariant,
    { w: number; h: number; body: string; roof: string; isVan?: boolean; isTaxi?: boolean }
  > = {
    ambassador: { w: 54, h: 92, body: '#f0ead6', roof: '#fffbf0' },
    hatchback: { w: 50, h: 78, body: '#3b82b6', roof: '#62a4d4' },
    tempo: { w: 58, h: 102, body: '#c44536', roof: '#eae2d6', isVan: true },
    taxi: { w: 52, h: 86, body: '#f2b705', roof: '#1d2428', isTaxi: true },
  };

  const s = styles[variant];
  const hw = s.w / 2;
  const hh = s.h / 2;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.roundRect(-hw + 3, -hh + 6, s.w, s.h, 13);
  ctx.fill();

  ctx.fillStyle = '#14181d';
  ctx.fillRect(-hw - 3, -hh + 14, 6, 17);
  ctx.fillRect(hw - 3, -hh + 14, 6, 17);
  ctx.fillRect(-hw - 3, hh - 31, 6, 17);
  ctx.fillRect(hw - 3, hh - 31, 6, 17);

  ctx.fillStyle = s.body;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, s.w, s.h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (s.isVan) {
    ctx.fillStyle = '#f2ece1';
    ctx.beginPath();
    ctx.roundRect(-hw + 3, -hh + 26, s.w - 6, s.h - 32, 6);
    ctx.fill();
    ctx.strokeStyle = '#c44536';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#e07a5f';
    ctx.fillRect(-hw + 9, -hh + 34, s.w - 18, 4);
    ctx.fillRect(-hw + 9, hh - 20, s.w - 18, 4);
    ctx.fillStyle = '#2d4b5a';
    ctx.beginPath();
    ctx.roundRect(-hw + 6, -hh + 6, s.w - 12, 16, 4);
    ctx.fill();
  } else {
    ctx.fillStyle = s.roof;
    ctx.beginPath();
    ctx.roundRect(-hw + 7, -hh + 21, s.w - 14, s.h - 42, 8);
    ctx.fill();

    ctx.fillStyle = '#284552';
    ctx.beginPath();
    ctx.roundRect(-hw + 7, -hh + 13, s.w - 14, 12, [6, 6, 2, 2]);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-hw + 8, hh - 24, s.w - 16, 11, [2, 2, 5, 5]);
    ctx.fill();

    if (variant === 'ambassador') {
      ctx.strokeStyle = '#b4bcc2';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-hw + 12, -hh + 28, s.w - 24, 24);
    }

    if (s.isTaxi) {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.roundRect(-11, -6, 22, 9, 2);
      ctx.fill();
      ctx.fillStyle = '#14191d';
      ctx.font = '800 5.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TAXI', 0, -1);
    }
  }

  // Tail-lights
  const brakeGlow = duskFactor > 0.25 ? 0.95 : 0.72;
  ctx.fillStyle = `rgba(239, 68, 68, ${brakeGlow})`;
  ctx.beginPath();
  ctx.roundRect(-hw + 5, hh - 5, 11, 5, 2);
  ctx.roundRect(hw - 16, hh - 5, 11, 5, 2);
  ctx.fill();

  if (duskFactor > 0.1) {
    const glow = ctx.createRadialGradient(-hw + 10, hh, 1, -hw + 10, hh, 18);
    glow.addColorStop(0, `rgba(255, 70, 70, ${0.42 * duskFactor})`);
    glow.addColorStop(1, 'rgba(255, 70, 70, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(-hw + 10, hh, 18, 0, Math.PI * 2);
    ctx.arc(hw - 10, hh, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  if (variant === 'tempo' && Math.sin(phase * 6) > 0.2) {
    ctx.fillStyle = '#ffb703';
    ctx.fillRect(-hw + 4, hh - 10, 6, 4);
    ctx.fillRect(hw - 10, hh - 10, 6, 4);
  }

  ctx.restore();
}

function drawTrafficCone(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 10, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1f2429';
  ctx.beginPath();
  ctx.roundRect(-16, 2, 32, 12, 4);
  ctx.fill();

  ctx.fillStyle = '#f96518';
  ctx.beginPath();
  ctx.moveTo(-12, 6);
  ctx.lineTo(-4, -20);
  ctx.lineTo(4, -20);
  ctx.lineTo(12, 6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff9ec';
  ctx.beginPath();
  ctx.moveTo(-9.2, -3);
  ctx.lineTo(9.2, -3);
  ctx.lineTo(7.4, -9);
  ctx.lineTo(-7.4, -9);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-6, -13);
  ctx.lineTo(6, -13);
  ctx.lineTo(5, -17);
  ctx.lineTo(-5, -17);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawBarricade(ctx: CanvasRenderingContext2D, x: number, y: number, width: number): void {
  ctx.save();
  ctx.translate(x, y);
  const hw = width / 2;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(-hw + 3, 6, width, 12);

  ctx.fillStyle = '#252b31';
  ctx.fillRect(-hw + 8, -10, 6, 24);
  ctx.fillRect(hw - 14, -10, 6, 24);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-hw, -12, width, 20, 4);
  ctx.clip();

  ctx.fillStyle = '#f5b318';
  ctx.fillRect(-hw, -12, width, 20);

  ctx.fillStyle = '#1b2024';
  for (let sx = -hw - 16; sx < hw + 16; sx += 20) {
    ctx.beginPath();
    ctx.moveTo(sx, -12);
    ctx.lineTo(sx + 10, -12);
    ctx.lineTo(sx + 2, 8);
    ctx.lineTo(sx - 8, 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = '#121619';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-hw, -12, width, 20, 4);
  ctx.stroke();

  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(0, -2, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawSamosa(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  t: number,
  magnetized: boolean
): void {
  const bob = magnetized ? 0 : Math.sin(t * 4.2) * 3.5;
  ctx.save();
  ctx.translate(x, y + bob);

  const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, magnetized ? 36 : 30);
  glow.addColorStop(0, magnetized ? 'rgba(244, 114, 182, 0.55)' : 'rgba(255, 205, 86, 0.45)');
  glow.addColorStop(1, 'rgba(255, 205, 86, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, magnetized ? 36 : 30, 0, Math.PI * 2);
  ctx.fill();

  if (!magnetized) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 18 - bob * 0.6, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.rotate(magnetized ? Math.sin(t * 16) * 0.14 : Math.sin(t * 2.5) * 0.08);
  const bodyGrad = ctx.createLinearGradient(-16, -16, 16, 14);
  bodyGrad.addColorStop(0, '#f4ba42');
  bodyGrad.addColorStop(0.55, '#d48224');
  bodyGrad.addColorStop(1, '#9f5614');
  ctx.fillStyle = bodyGrad;

  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.quadraticCurveTo(18, 2, 19, 12);
  ctx.quadraticCurveTo(0, 18, -19, 12);
  ctx.quadraticCurveTo(-18, 2, 0, -20);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#6c3408';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = '#8b4610';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.quadraticCurveTo(3, 2, -4, 14);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 232, 163, 0.65)';
  ctx.beginPath();
  ctx.ellipse(-6, 1, 3.2, 2.2, -0.4, 0, Math.PI * 2);
  ctx.ellipse(7, 5, 2.5, 1.8, 0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 250, 240, 0.62)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i += 2) {
    const wy = (t * 18 + (i > 0 ? 5 : 0)) % 14;
    ctx.globalAlpha = 1 - wy / 14;
    ctx.beginPath();
    ctx.moveTo(i * 5, -18 - wy);
    ctx.quadraticCurveTo(i * 5 + 3 * Math.sin(t * 6 + i), -23 - wy, i * 4, -27 - wy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

/** Power-up 1: Kulhad Chai (Temporary Invincibility) */
function drawKulhadChai(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const bob = Math.sin(t * 3.8) * 4;
  ctx.save();
  ctx.translate(x, y + bob);

  // Golden shield aura badge
  const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 40);
  aura.addColorStop(0, 'rgba(255, 204, 77, 0.72)');
  aura.addColorStop(1, 'rgba(255, 204, 77, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.fill();

  // Rotating ring signaling power-up
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.9)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = -t * 35;
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Dark backing disc for maximum asphalt contrast
  ctx.fillStyle = '#2d1a0d';
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();

  // Terracotta kulhad cup
  const clayGrad = ctx.createLinearGradient(-12, 0, 12, 0);
  clayGrad.addColorStop(0, '#c86a3a');
  clayGrad.addColorStop(0.45, '#e88b55');
  clayGrad.addColorStop(1, '#944320');
  ctx.fillStyle = clayGrad;
  ctx.beginPath();
  ctx.moveTo(-11, -7);
  ctx.lineTo(11, -7);
  ctx.lineTo(8, 13);
  ctx.quadraticCurveTo(0, 16, -8, 13);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5c2610';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Frothy chai top
  ctx.fillStyle = '#d49a5d';
  ctx.beginPath();
  ctx.ellipse(0, -7, 11, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff5e0';
  ctx.beginPath();
  ctx.ellipse(-2, -7.5, 4.5, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rising steam
  ctx.strokeStyle = '#fff8e7';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const wy = (t * 20 + i * 7) % 14;
    ctx.globalAlpha = 1 - wy / 14;
    const sx = i === 0 ? -4 : 4;
    ctx.beginPath();
    ctx.moveTo(sx, -11 - wy);
    ctx.quadraticCurveTo(sx + Math.sin(t * 7 + i * 2) * 4, -15 - wy, sx, -19 - wy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

/** Power-up 2: Turbo Boost (Speed without danger) */
function drawTurboCanister(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const bob = Math.sin(t * 4.6) * 4;
  ctx.save();
  ctx.translate(x, y + bob);

  // Cyan-electric glow halo
  const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 40);
  aura.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
  aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.95)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = t * 50;
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Backing disc
  ctx.fillStyle = '#0a2540';
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();

  // Sharp double-lightning bolt icon
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(4, -15);
  ctx.lineTo(-9, 2);
  ctx.lineTo(-1, 2);
  ctx.lineTo(-5, 15);
  ctx.lineTo(10, -3);
  ctx.lineTo(2, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner hot white core
  ctx.fillStyle = '#f0f9ff';
  ctx.beginPath();
  ctx.moveTo(2, -9);
  ctx.lineTo(-5, 0);
  ctx.lineTo(1, 0);
  ctx.lineTo(-2, 9);
  ctx.lineTo(5, -1);
  ctx.lineTo(0, -1);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/** Power-up 3: Samosa Magnet (Auto-pull nearby samosas) */
function drawMagnetItem(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const bob = Math.sin(t * 4.2) * 4;
  ctx.save();
  ctx.translate(x, y + bob);

  // Vibrant magenta-rose magnetic halo
  const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 40);
  aura.addColorStop(0, 'rgba(244, 114, 182, 0.7)');
  aura.addColorStop(1, 'rgba(244, 114, 182, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(249, 168, 212, 0.95)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([8, 6]);
  ctx.lineDashOffset = -t * 40;
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Backing disc
  ctx.fillStyle = '#2d0f24';
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();

  // Classic horseshoe magnet
  ctx.rotate(Math.sin(t * 3.5) * 0.14);
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(0, -2, 10, 0, Math.PI, false);
  ctx.moveTo(-10, -2);
  ctx.lineTo(-10, -11);
  ctx.moveTo(10, -2);
  ctx.lineTo(10, -11);
  ctx.stroke();

  // Silver steel pole tips
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(-13.5, -13, 7, 5);
  ctx.fillRect(6.5, -13, 7, 5);

  ctx.restore();
}

function drawRoadsideProp(
  ctx: CanvasRenderingContext2D,
  prop: RoadsideProp,
  metrics: RoadMetrics,
  duskFactor: number,
  time: number
): void {
  const { roadX, roadW } = metrics;
  const isLeft = prop.side === 'left';

  if (prop.kind === 'lamp') {
    const lampX = isLeft ? roadX - 18 : roadX + roadW + 18;
    if (lampX < -40 || lampX > metrics.width + 40) return;
    ctx.save();
    ctx.translate(lampX, prop.y);
    ctx.fillStyle = '#1e282d';
    ctx.fillRect(-3, -4, 6, 8);
    const glowAlpha = lerp(0.12, 0.5, duskFactor);
    const reach = isLeft ? 28 : -28;
    const glow = ctx.createRadialGradient(reach, 0, 2, reach, 0, 62);
    glow.addColorStop(0, `rgba(255, 214, 120, ${glowAlpha})`);
    glow.addColorStop(1, 'rgba(255, 214, 120, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(reach, 0, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = duskFactor > 0.25 ? '#ffe79a' : '#d1d5db';
    ctx.beginPath();
    ctx.arc(isLeft ? 10 : -10, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const offsetDist = 36 + (prop.variant % 2) * 26;
  const px = isLeft ? roadX - offsetDist : roadX + roadW + offsetDist;
  if (px < -50 || px > metrics.width + 50) return;

  ctx.save();
  ctx.translate(px, prop.y);

  switch (prop.kind) {
    case 'tree': {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(4, 10, 24, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2e6f40';
      ctx.beginPath();
      ctx.arc(-6, -4, 17, 0, Math.PI * 2);
      ctx.arc(10, 2, 16, 0, Math.PI * 2);
      ctx.arc(2, -11, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#489352';
      ctx.beginPath();
      ctx.arc(-2, -8, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'gulmohar': {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(4, 10, 25, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#33673b';
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e75126';
      ctx.beginPath();
      ctx.arc(-8, -6, 11, 0, Math.PI * 2);
      ctx.arc(9, -3, 10, 0, Math.PI * 2);
      ctx.arc(1, 7, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.arc(-3, -9, 4.5, 0, Math.PI * 2);
      ctx.arc(8, -1, 3.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'palm': {
      const sway = Math.sin(time * 2 + prop.variant) * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(8, 12, 22, 12, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2d7a4f';
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3 + sway * 0.02);
        ctx.beginPath();
        ctx.ellipse(14, 0, 17, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#6b4226';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'stall': {
      if (metrics.shoulderW < 62) break;
      const awningColor = prop.variant % 2 === 0 ? '#d64531' : '#1b7a78';
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.roundRect(-24, -36, 48, 76, 6);
      ctx.fill();
      ctx.fillStyle = awningColor;
      ctx.beginPath();
      ctx.roundRect(-22, -38, 44, 72, 5);
      ctx.fill();
      ctx.fillStyle = '#fdf0d5';
      for (let sy = -34; sy < 30; sy += 16) {
        ctx.fillRect(-21, sy, 42, 6);
      }
      ctx.strokeStyle = '#3b2416';
      ctx.lineWidth = 2;
      ctx.strokeRect(-22, -38, 44, 72);
      break;
    }
    case 'sign': {
      if (metrics.shoulderW < 85 || !prop.signText) break;
      ctx.fillStyle = '#f5b318';
      ctx.strokeStyle = '#6b2f0c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-36, -13, 72, 26, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#241409';
      ctx.font = '800 8px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(prop.signText, 0, 0.5);
      break;
    }
  }

  ctx.restore();
}

function drawCheckpointArch(
  ctx: CanvasRenderingContext2D,
  roadX: number,
  roadW: number,
  y: number,
  label: string,
  duskFactor: number
): void {
  ctx.save();
  ctx.fillStyle = '#d98a16';
  ctx.fillRect(roadX - 10, y - 6, 12, 22);
  ctx.fillRect(roadX + roadW - 2, y - 6, 12, 22);

  const grad = ctx.createLinearGradient(roadX, y, roadX + roadW, y);
  grad.addColorStop(0, '#0f3d3e');
  grad.addColorStop(0.5, '#195c58');
  grad.addColorStop(1, '#0f3d3e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(roadX - 6, y - 16, roadW + 12, 30, 8);
  ctx.fill();

  ctx.strokeStyle = '#f5b318';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const bulbCount = Math.floor(roadW / 32);
  for (let i = 1; i < bulbCount; i++) {
    const bx = roadX + (roadW / bulbCount) * i;
    ctx.fillStyle = i % 2 === 0 ? '#ffd166' : '#ff9f1c';
    ctx.globalAlpha = lerp(0.75, 1, duskFactor);
    ctx.beginPath();
    ctx.arc(bx, y + 14, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#fff5d6';
  ctx.font = '800 13px "Bricolage Grotesque", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), roadX + roadW / 2, y - 1);

  ctx.restore();
}
