import React, { useEffect, useRef, useState } from 'react';

interface Tilt3DProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  perspective?: number;
  enableGyroscope?: boolean;
}

interface TiltState {
  rx: number;
  ry: number;
  ox: number;
  oy: number;
  active: boolean;
}

const REST_STATE: TiltState = { rx: 0, ry: 0, ox: 50, oy: 50, active: false };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

interface DeviceOrientationEventWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/**
 * Optional helper for iOS 13+ Safari where DeviceOrientation requires a user gesture.
 * Never call automatically on page load.
 */
export async function requestTiltGyroscopePermission(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
    return false;
  }
  const ctor = DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
  if (typeof ctor.requestPermission === 'function') {
    try {
      const result = await ctor.requestPermission();
      return result === 'granted';
    } catch {
      return false;
    }
  }
  return true;
}

export const Tilt3D: React.FC<Tilt3DProps> = ({
  children,
  className = '',
  maxTilt = 8,
  perspective = 1000,
  enableGyroscope = true,
}) => {
  const [tilt, setTilt] = useState<TiltState>(REST_STATE);
  const [reducedMotion, setReducedMotion] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const isPointerActiveRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Optional DeviceOrientation fallback when hardware emits events without prompting.
  useEffect(() => {
    if (!enableGyroscope || reducedMotion || typeof window === 'undefined') return;
    if (typeof DeviceOrientationEvent === 'undefined') return;
    const ctor = DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
    // Skip auto-attach on iOS versions that require an explicit gesture prompt.
    if (typeof ctor.requestPermission === 'function') return;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (isPointerActiveRef.current) return;
      if (event.gamma === null && event.beta === null) return;
      const gx = clamp((event.gamma ?? 0) / 30, -1, 1);
      const gy = clamp(((event.beta ?? 45) - 45) / 30, -1, 1);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        setTilt({
          rx: Number((-gy * maxTilt * 0.65).toFixed(2)),
          ry: Number((gx * maxTilt * 0.65).toFixed(2)),
          ox: Number((50 + gx * 25).toFixed(1)),
          oy: Number((50 + gy * 25).toFixed(1)),
          active: false,
        });
      });
    };

    window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [enableGyroscope, maxTilt, reducedMotion]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const updateFromPoint = (clientX: number, clientY: number, el: HTMLDivElement) => {
    if (reducedMotion) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const normX = clamp((clientX - rect.left) / rect.width, 0, 1);
    const normY = clamp((clientY - rect.top) / rect.height, 0, 1);
    const px = normX - 0.5;
    const py = normY - 0.5;

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      setTilt({
        rx: Number((-py * maxTilt).toFixed(2)),
        ry: Number((px * maxTilt).toFixed(2)),
        ox: Number((normX * 100).toFixed(1)),
        oy: Number((normY * 100).toFixed(1)),
        active: true,
      });
    });
  };

  const resetTilt = () => {
    isPointerActiveRef.current = false;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    setTilt(REST_STATE);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    isPointerActiveRef.current = true;
    updateFromPoint(e.clientX, e.clientY, e.currentTarget);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    isPointerActiveRef.current = true;
    const touch = e.touches[0];
    updateFromPoint(touch.clientX, touch.clientY, e.currentTarget);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    // Allow normal pinch/multi-touch and vertical page scrolling without locking scroll.
    if (e.touches.length !== 1) {
      resetTilt();
      return;
    }
    const touch = e.touches[0];
    updateFromPoint(touch.clientX, touch.clientY, e.currentTarget);
  };

  const transition = reducedMotion
    ? 'none'
    : tilt.active
    ? 'transform 80ms ease-out'
    : 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)';

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ perspective: `${perspective}px`, touchAction: 'pan-y' }}
      onMouseMove={handleMouseMove}
      onMouseLeave={resetTilt}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={resetTilt}
      onTouchCancel={resetTilt}
    >
      <div
        className="h-full w-full will-change-transform motion-reduce:transform-none motion-reduce:transition-none"
        style={{
          transform: reducedMotion
            ? 'none'
            : `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(0)`,
          transformOrigin: `${tilt.ox}% ${tilt.oy}%`,
          transformStyle: 'preserve-3d',
          transition,
        }}
      >
        {children}
      </div>
    </div>
  );
};
