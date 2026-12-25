import React, { useEffect, useRef } from 'react';

const COLOURS = ['#F2DC5D', '#E3C400', '#FFFFFF', '#1D1D1F', '#AEAEB2'];
const DRAG = 0.985;
const GRAVITY = 0.32;

type Shape = 'paper' | 'washer' | 'wire' | 'spark';

/** One burst of paper, washers, wire ends and sparks from both lower corners. Runs once and removes itself. */
export const PartyBlast: React.FC<{ onEnd: () => void }> = ({ onEnd }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const end = useRef(onEnd);
  end.current = onEnd;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      end.current();
      return;
    }
    // The browser puts popups above everything else, so the blast has to join them to be seen over one.
    canvas.showPopover?.();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const power = Math.sqrt(h) * 0.86;
    const pieces = Array.from({ length: w < 700 ? 110 : 180 }, (_, i) => {
      const left = i % 2 === 0;
      const angle = (left ? -1 : -2.14) + (Math.random() - 0.5) * 0.9;
      const speed = power * (0.45 + Math.random() * 0.75);
      const shapes: Shape[] = ['paper', 'paper', 'paper', 'washer', 'wire', 'spark'];
      return {
        x: left ? -10 : w + 10,
        y: h * 0.92,
        vx: Math.cos(angle) * speed * (w < 700 ? 0.55 : 1),
        vy: Math.sin(angle) * speed,
        size: 5 + Math.random() * 7,
        turn: Math.random() * 6.28,
        spin: (Math.random() - 0.5) * 0.3,
        flip: Math.random() * 6.28,
        colour: COLOURS[i % COLOURS.length],
        shape: shapes[Math.floor(Math.random() * shapes.length)],
      };
    });

    let frame = 0;
    let last = performance.now();
    const started = last;
    const draw = (now: number) => {
      const step = Math.min((now - last) / 16.7, 3);
      last = now;
      ctx.clearRect(0, 0, w, h);
      const fade = Math.min(1, Math.max(0, (4200 - (now - started)) / 900));
      ctx.globalAlpha = fade;
      let visible = false;
      for (const p of pieces) {
        p.vx *= DRAG ** step;
        p.vy = (p.vy + GRAVITY * step) * DRAG ** step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.turn += p.spin * step;
        p.flip += 0.14 * step;
        if (p.y < h + 30) visible = true;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.turn);
        ctx.fillStyle = ctx.strokeStyle = p.colour;
        if (p.shape === 'paper') {
          ctx.scale(1, Math.cos(p.flip));
          ctx.fillRect(-p.size / 2, -p.size, p.size, p.size * 2);
        } else if (p.shape === 'washer') {
          ctx.scale(1, Math.cos(p.flip) * 0.5 + 0.5);
          ctx.lineWidth = p.size * 0.45;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.7, 0, 6.29);
          ctx.stroke();
        } else if (p.shape === 'wire') {
          ctx.lineWidth = 2.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-p.size * 1.6, 0);
          ctx.bezierCurveTo(-p.size, -p.size * 1.6, p.size, p.size * 1.6, p.size * 1.6, 0);
          ctx.stroke();
        } else {
          const s = p.size;
          ctx.beginPath();
          [[0.2, -1.3], [-0.7, 0.2], [-0.05, 0.2], [-0.2, 1.3], [0.7, -0.25], [0.05, -0.25]].forEach(([x, y]) => ctx.lineTo(x * s, y * s));
          ctx.fill();
        }
        ctx.restore();
      }
      if (visible && fade > 0) frame = requestAnimationFrame(draw);
      else end.current();
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={ref} popover="manual" aria-hidden="true" className="nv-blast" />;
};
