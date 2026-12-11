import React, { useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';

interface RegistrationCelebrationProps {
  active: boolean;
  onComplete?: () => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  vr: number;
  tiltPhase: number;
  tiltSpeed: number;
  opacity: number;
}

interface BalloonSpec {
  id: number;
  leftPct: number;
  size: number;
  color: string;
  highlight: string;
  delay: number;
  duration: number;
  sway: number;
}

const CONFETTI_COLORS = [
  '#22c55e',
  '#eab308',
  '#38bdf8',
  '#f43f5e',
  '#a855f7',
  '#fb923c',
  '#facc15',
  '#ffffff',
];

const BALLOON_PALETTE = [
  { color: '#22c55e', highlight: '#86efac' },
  { color: '#eab308', highlight: '#fef08a' },
  { color: '#ef4444', highlight: '#fca5a5' },
  { color: '#3b82f6', highlight: '#93c5fd' },
  { color: '#a855f7', highlight: '#d8b4fe' },
  { color: '#f97316', highlight: '#fdba74' },
  { color: '#ec4899', highlight: '#f9a8d4' },
];

export const RegistrationCelebration: React.FC<RegistrationCelebrationProps> = ({
  active,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const balloons = useMemo<BalloonSpec[]>(() => {
    return Array.from({ length: 16 }, (_, idx) => {
      const palette = BALLOON_PALETTE[idx % BALLOON_PALETTE.length];
      return {
        id: idx,
        leftPct: 4 + ((idx * 6.1) % 90),
        size: 40 + (idx % 4) * 8,
        color: palette.color,
        highlight: palette.highlight,
        delay: (idx % 6) * 0.28,
        duration: 4.4 + (idx % 4) * 0.55,
        sway: (idx % 2 === 0 ? 1 : -1) * (18 + (idx % 5) * 8),
      };
    });
  }, []);

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const pieces: ConfettiPiece[] = [];
    const spawnBurst = (originX: number, originY: number, count: number, spreadAngle: number, baseAngle: number) => {
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (Math.random() - 0.5) * spreadAngle;
        const speed = 6 + Math.random() * 11;
        pieces.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          w: 7 + Math.random() * 6,
          h: 4 + Math.random() * 5,
          color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.22,
          tiltPhase: Math.random() * Math.PI * 2,
          tiltSpeed: 0.08 + Math.random() * 0.12,
          opacity: 1,
        });
      }
    };

    const w = window.innerWidth;
    const h = window.innerHeight;
    // Left and right bottom cannon bursts + top shower
    spawnBurst(w * 0.12, h * 0.85, 65, 0.9, -Math.PI * 0.35);
    spawnBurst(w * 0.88, h * 0.85, 65, 0.9, -Math.PI * 0.65);
    spawnBurst(w * 0.5, h * 0.15, 55, Math.PI * 0.9, Math.PI * 0.5);

    const secondBurstTimer = window.setTimeout(() => {
      spawnBurst(window.innerWidth * 0.25, window.innerHeight * 0.78, 45, 1.0, -Math.PI * 0.42);
      spawnBurst(window.innerWidth * 0.75, window.innerHeight * 0.78, 45, 1.0, -Math.PI * 0.58);
    }, 650);

    const startTime = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = now - startTime;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      ctx.clearRect(0, 0, vw, vh);

      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 0.22;
        p.x += p.vx + Math.sin(p.tiltPhase) * 0.7;
        p.y += p.vy;
        p.rotation += p.vr;
        p.tiltPhase += p.tiltSpeed;

        if (elapsed > 3600) {
          p.opacity = Math.max(0, p.opacity - 0.018);
        }

        if (p.y > vh + 40 || p.opacity <= 0.02) {
          pieces.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = p.opacity;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const scaleY = Math.cos(p.tiltPhase);
        ctx.scale(1, Math.abs(scaleY) < 0.2 ? 0.2 : scaleY);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }

      if (elapsed < 5600 && pieces.length > 0) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, vw, vh);
      }
    };

    rafId = requestAnimationFrame(frame);

    const doneTimer = window.setTimeout(() => {
      onComplete?.();
    }, 5800);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(secondBurstTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('resize', resize);
    };
  }, [active, onComplete]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[70] pointer-events-none overflow-hidden"
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {balloons.map((b) => (
        <motion.div
          key={b.id}
          initial={{ y: '108vh', x: 0, opacity: 0.95, scale: 0.9 }}
          animate={{
            y: '-28vh',
            x: [0, b.sway, -b.sway * 0.65, b.sway * 0.4, 0],
            opacity: [0, 1, 1, 1, 0],
            scale: [0.92, 1, 1.03, 1],
          }}
          transition={{
            duration: b.duration,
            delay: b.delay,
            ease: 'easeOut',
          }}
          className="absolute top-0"
          style={{ left: `${b.leftPct}%`, width: `${b.size}px` }}
        >
          <svg
            viewBox="0 0 60 110"
            className="w-full h-auto drop-shadow-lg"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Wavy string */}
            <path
              d="M30 68 C24 78, 36 88, 28 98 C25 103, 31 107, 30 110"
              stroke="rgba(255,255,255,0.75)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Balloon knot */}
            <path d="M26 67 L34 67 L30 61 Z" fill={b.color} />
            {/* Balloon body */}
            <ellipse cx="30" cy="34" rx="23" ry="28" fill={b.color} />
            {/* Specular highlight */}
            <ellipse
              cx="21"
              cy="22"
              rx="6"
              ry="11"
              transform="rotate(-22 21 22)"
              fill={b.highlight}
              opacity="0.7"
            />
          </svg>
        </motion.div>
      ))}
    </div>
  );
};
