import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Coffee,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ChaiDashEngine } from './game/engine';
import { HudSnapshot } from './game/types';

const HERO_IMAGE_PATH = '/src/assets/images/chai_tapri_hero_1798273756270.jpg';

const INITIAL_HUD: HudSnapshot = {
  state: 'TITLE_MENU',
  score: 0,
  best: 0,
  samosas: 0,
  chaiCups: 0,
  turbos: 0,
  magnets: 0,
  distanceM: 0,
  combo: 1,
  comboTimer: 0,
  speedKmh: 37,
  invincibleRatio: 0,
  invincibleSec: 0,
  turboRatio: 0,
  turboSec: 0,
  magnetRatio: 0,
  magnetSec: 0,
  nearMisses: 0,
  checkpoint: 'Gali Naka',
  isNewBest: false,
  crashReason: null,
  muted: false,
};

function HeroBanner({ failed, onError }: { failed: boolean; onError: () => void }) {
  if (failed) {
    return (
      <div className="relative h-44 w-full bg-gradient-to-br from-[#2a4d4c] via-[#183439] to-[#102126] flex items-center justify-center overflow-hidden">
        <svg viewBox="0 0 240 120" className="w-56 h-28" aria-hidden="true">
          <rect x="0" y="96" width="240" height="24" fill="#2c323a" />
          <line x1="0" y1="108" x2="240" y2="108" stroke="#f5b318" strokeWidth="3" strokeDasharray="16 14" />
          <g transform="translate(86, 38)">
            <rect x="6" y="16" width="60" height="36" rx="10" fill="#138a52" />
            <rect x="10" y="8" width="52" height="26" rx="9" fill="#f5b318" />
            <rect x="18" y="14" width="22" height="14" rx="4" fill="#7ad1d9" />
            <circle cx="20" cy="56" r="8" fill="#14191e" />
            <circle cx="54" cy="56" r="8" fill="#14191e" />
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div className="relative h-44 sm:h-48 w-full overflow-hidden bg-[#142a30]">
      <img
        src={HERO_IMAGE_PATH}
        alt="Auto-rickshaw speeding toward a warm roadside chai tapri"
        referrerPolicy="no-referrer"
        onError={onError}
        className="h-full w-full object-cover object-center"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#13262c] via-[#13262c]/30 to-transparent" />
    </div>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ChaiDashEngine | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new ChaiDashEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.startLoop();

    const handleResize = () => engine.resize();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        engine.moveLane(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        engine.moveLane(1);
      } else if (e.key === 'h' || e.key === 'H') {
        engine.honk();
      } else if (e.key === ' ' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        if (e.key === ' ' && hudRef.current.state === 'TITLE_MENU') {
          engine.startGame();
        } else if (e.key === ' ' && hudRef.current.state === 'GAME_OVER') {
          engine.startGame();
        } else {
          engine.togglePause();
        }
      } else if (e.key === 'Enter') {
        if (hudRef.current.state === 'TITLE_MENU' || hudRef.current.state === 'GAME_OVER') {
          engine.startGame();
        }
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const hudRef = useRef(hud);
  hudRef.current = hud;

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (hud.state !== 'PLAYING') return;
    touchStartXRef.current = e.clientX;
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (hud.state !== 'PLAYING') return;
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 28) {
      engineRef.current?.moveLane(dx > 0 ? 1 : -1);
    } else {
      engineRef.current?.handleTapAt(e.clientX);
    }
  };

  const totalPowerUps = hud.chaiCups + hud.turbos + hud.magnets;
  const hasActivePowerUp =
    hud.invincibleRatio > 0 || hud.turboRatio > 0 || hud.magnetRatio > 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0e1d22] text-[#faf3e0]">
      {/* Live Full-Viewport Game Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerUp={handleCanvasPointerUp}
        className="block h-full w-full cursor-pointer"
        aria-label="Chai Tapri Dash road canvas"
      />

      {/* Top HUD Bar — Clean unboxed tabular stats + accessible controls */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col bg-gradient-to-b from-[#0b191e]/85 via-[#0b191e]/45 to-transparent px-4 pt-3 pb-5 sm:px-6">
        <div className="flex items-center justify-between gap-4">
          <div className="hud-text-shadow flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-sm font-bold tabular-nums text-[#faf3e0] sm:text-base">
            <span>
              <span className="font-sans text-xs font-medium text-[#d7cfc0]">Score </span>
              {hud.score}
            </span>
            <span className="text-[#faf3e0]/35" aria-hidden="true">·</span>
            <span>
              <span className="font-sans text-xs font-medium text-[#d7cfc0]">Best </span>
              <span className="text-[#ffd166]">{hud.best}</span>
            </span>
            {hud.state !== 'TITLE_MENU' && (
              <>
                <span className="text-[#faf3e0]/35" aria-hidden="true">·</span>
                <span>
                  <span className="font-sans text-xs font-medium text-[#d7cfc0]">Samose </span>
                  {hud.samosas}
                </span>
                <span className="hidden text-[#faf3e0]/35 sm:inline" aria-hidden="true">·</span>
                <span className="hidden sm:inline">
                  {hud.distanceM} m
                </span>
              </>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            {hud.state === 'PLAYING' && (
              <button
                type="button"
                onClick={() => engineRef.current?.honk()}
                aria-label="Honk auto horn"
                title="Horn (H)"
                className="flex h-11 px-3 items-center justify-center rounded-lg bg-[#10242b]/80 text-xs font-semibold text-[#ffd166] transition-colors hover:bg-[#18353f] focus-visible:outline-2 focus-visible:outline-[#ffd166] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Horn
              </button>
            )}
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
              className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#10242b]/80 text-[#faf3e0] transition-colors hover:bg-[#18353f] focus-visible:outline-2 focus-visible:outline-[#ffd166] shrink-0 cursor-pointer"
            >
              {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            {(hud.state === 'PLAYING' || hud.state === 'PAUSED') && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label={hud.state === 'PAUSED' ? 'Resume game' : 'Pause game'}
                className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#10242b]/80 text-[#faf3e0] transition-colors hover:bg-[#18353f] focus-visible:outline-2 focus-visible:outline-[#ffd166] shrink-0 cursor-pointer"
              >
                {hud.state === 'PAUSED' ? (
                  <Play className="h-5 w-5 fill-current" />
                ) : (
                  <Pause className="h-5 w-5 fill-current" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Active Power-Up Timers (only visible when triggered) */}
        {hud.state === 'PLAYING' && (hasActivePowerUp || hud.combo > 1) && (
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3">
            {hud.invincibleRatio > 0 && (
              <div className="flex w-44 items-center gap-2 rounded-lg bg-[#1f160c]/88 px-2.5 py-1.5 backdrop-blur-sm">
                <Coffee className="h-4 w-4 shrink-0 text-[#ffd166]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold leading-none text-[#ffe8a3]">
                    <span className="truncate">Kulhad Chai</span>
                    <span className="font-mono tabular-nums">{hud.invincibleSec}s</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#ffd166] transition-[width] duration-75"
                      style={{ width: `${Math.max(0, Math.min(100, hud.invincibleRatio * 100))}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {hud.turboRatio > 0 && (
              <div className="flex w-44 items-center gap-2 rounded-lg bg-[#082032]/88 px-2.5 py-1.5 backdrop-blur-sm">
                <Zap className="h-4 w-4 shrink-0 text-[#38bdf8]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold leading-none text-[#bae6fd]">
                    <span className="truncate">Turbo</span>
                    <span className="font-mono tabular-nums">{hud.turboSec}s</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#38bdf8] transition-[width] duration-75"
                      style={{ width: `${Math.max(0, Math.min(100, hud.turboRatio * 100))}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {hud.magnetRatio > 0 && (
              <div className="flex w-44 items-center gap-2 rounded-lg bg-[#2a0f22]/88 px-2.5 py-1.5 backdrop-blur-sm">
                <Magnet className="h-4 w-4 shrink-0 text-[#f472b6]" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold leading-none text-[#fbcfe8]">
                    <span className="truncate">Magnet</span>
                    <span className="font-mono tabular-nums">{hud.magnetSec}s</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#f472b6] transition-[width] duration-75"
                      style={{ width: `${Math.max(0, Math.min(100, hud.magnetRatio * 100))}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {hud.combo > 1 && (
              <div className="hud-text-shadow flex items-center gap-2 font-mono text-xs font-bold tabular-nums text-[#ffd166]">
                <span>x{hud.combo} Combo</span>
                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-[#f5b318] transition-[width] duration-75"
                    style={{ width: `${Math.max(0, Math.min(100, hud.comboTimer * 100))}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Bottom Touch Steering Controls */}
      {hud.state === 'PLAYING' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex items-center justify-between px-5 sm:px-8">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              engineRef.current?.moveLane(-1);
            }}
            aria-label="Move left"
            className="pointer-events-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#0b191e]/75 text-[#faf3e0] shadow-lg ring-1 ring-white/25 transition-transform active:scale-90 sm:h-14 sm:w-14 sm:opacity-65 sm:hover:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="h-8 w-8" />
          </button>

          <span className="hud-text-shadow hidden font-mono text-xs text-[#faf3e0]/75 sm:inline tabular-nums">
            {hud.speedKmh} km/h · {hud.checkpoint}
          </span>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              engineRef.current?.moveLane(1);
            }}
            aria-label="Move right"
            className="pointer-events-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#0b191e]/75 text-[#faf3e0] shadow-lg ring-1 ring-white/25 transition-transform active:scale-90 sm:h-14 sm:w-14 sm:opacity-65 sm:hover:opacity-100 cursor-pointer"
          >
            <ChevronRight className="h-8 w-8" />
          </button>
        </div>
      )}

      {/* Title Menu Overlay */}
      {hud.state === 'TITLE_MENU' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#09161b]/55 p-4 backdrop-blur-[2px]">
          <div className="animate-panel-enter w-full max-w-md overflow-hidden rounded-2xl bg-[#13262c] shadow-2xl">
            <HeroBanner
              failed={heroImgFailed}
              onError={() => setHeroImgFailed(true)}
            />

            <div className="p-6 text-center">
              <h1
                className="font-display text-4xl font-extrabold tracking-tight text-[#ffd166] sm:text-[42px] leading-[1.02]"
                style={{ textWrap: 'balance' }}
              >
                Chai Tapri Dash
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#dfe8e9]">
                Tapri tak pahunchne ke liye traffic se bacho aur raste ke garma-garam samose collect karo.
              </p>

              {/* Road Power-Ups Legend (clean hairline layout, zero nested cards) */}
              <div className="mt-5 grid grid-cols-3 gap-2 border-y border-white/10 py-3.5 text-center">
                <div className="flex flex-col items-center gap-1">
                  <Coffee className="h-5 w-5 text-[#ffd166]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#faf3e0]">Kulhad Chai</span>
                  <span className="text-[11px] text-[#b4c6ca]">Invincible</span>
                </div>
                <div className="flex flex-col items-center gap-1 border-x border-white/10 px-1">
                  <Zap className="h-5 w-5 text-[#38bdf8]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#faf3e0]">Turbo</span>
                  <span className="text-[11px] text-[#b4c6ca]">Safe speed</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <Magnet className="h-5 w-5 text-[#f472b6]" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#faf3e0]">Magnet</span>
                  <span className="text-[11px] text-[#b4c6ca]">Pull samose</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5b318] px-6 py-3.5 font-display text-lg font-extrabold text-[#122026] shadow-lg transition-transform duration-150 hover:bg-[#ffc334] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd166] whitespace-nowrap cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                Start Game
              </button>

              <p className="mt-3 text-xs text-[#9fb3b7]">
                Arrow keys, A/D, tap, or swipe to steer · H for horn
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Paused Overlay */}
      {hud.state === 'PAUSED' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#09161b]/65 p-4 backdrop-blur-sm">
          <div className="animate-panel-enter w-full max-w-xs rounded-2xl bg-[#13262c] p-6 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold text-[#ffd166]">Paused</h2>
            <p className="mt-1.5 text-sm text-[#c7d6d9]">
              Chai break chal raha hai.
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5b318] px-5 py-3 font-display text-base font-extrabold text-[#122026] transition-transform hover:bg-[#ffc334] active:scale-[0.98] whitespace-nowrap cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-5 py-3 text-sm font-semibold text-[#faf3e0] transition-colors hover:bg-white/15 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Restart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Summary Overlay */}
      {hud.state === 'GAME_OVER' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#09161b]/70 p-4 backdrop-blur-sm">
          <div className="animate-panel-enter w-full max-w-sm rounded-2xl bg-[#13262c] p-6 text-center shadow-2xl">
            <h2
              className="font-display text-4xl font-extrabold tracking-tight text-[#ffd166]"
              style={{ textWrap: 'balance' }}
            >
              {hud.isNewBest ? 'New Best!' : 'Auto Band!'}
            </h2>
            <p className="mt-2 text-sm text-[#dce6e8]">
              {hud.isNewBest
                ? 'Wah champion! Tumne naya record bana diya.'
                : hud.crashReason === 'barricade'
                ? 'Barricade beech mein aa gaya! Ek aur try maaro.'
                : hud.crashReason === 'cone'
                ? 'Road cone se takkar ho gayi! Phir se daudo.'
                : 'Traffic aa gaya! Ek aur garma-garam try maaro.'}
            </p>

            {/* Clean Tabular Run Summary */}
            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-white/10 py-4 text-left">
              <div>
                <dt className="text-xs text-[#9fb3b7]">Score</dt>
                <dd className="font-mono text-2xl font-bold tabular-nums text-[#faf3e0]">
                  {hud.score}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#9fb3b7]">Best</dt>
                <dd className="font-mono text-2xl font-bold tabular-nums text-[#ffd166]">
                  {hud.best}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#9fb3b7]">Samose</dt>
                <dd className="font-mono text-lg font-bold tabular-nums text-[#faf3e0]">
                  {hud.samosas}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#9fb3b7]">Distance</dt>
                <dd className="font-mono text-lg font-bold tabular-nums text-[#faf3e0]">
                  {hud.distanceM} m
                </dd>
              </div>
              <div className="col-span-2 flex items-center justify-between pt-1 text-xs text-[#c7d6d9]">
                <span>Power-ups collected</span>
                <span className="font-mono font-semibold tabular-nums text-[#faf3e0]">
                  {totalPowerUps} ({hud.chaiCups} Chai · {hud.turbos} Turbo · {hud.magnets} Magnet)
                </span>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#f5b318] px-6 py-3.5 font-display text-lg font-extrabold text-[#122026] shadow-lg transition-transform duration-150 hover:bg-[#ffc334] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffd166] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-5 w-5" />
              Phir Se Khelo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
