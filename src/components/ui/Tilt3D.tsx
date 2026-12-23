import React, { useCallback, useEffect, useRef, useState } from 'react';

interface Tilt3DProps {
  children: React.ReactNode;
  className?: string;
  /** Degrees of lean when the pointer is at the very edge. Small for wide panels, larger for pictures. */
  maxTilt?: number;
  perspective?: number;
  /** Off by default: a page holds many tilts, and each would listen to the motion sensor. */
  enableGyroscope?: boolean;
}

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

const SPRING_BACK = 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)';
const FOLLOW = 'transform 90ms ease-out';
/** Browsers send fake mouse events after a tap. Without this gap a tapped card would stay tilted. */
const GHOST_MOUSE_MS = 1000;

/** Do not put one Tilt3D inside another: taps on the inner one can get lost while the outer leans. */
export const Tilt3D: React.FC<Tilt3DProps> = ({
  children,
  className = '',
  maxTilt = 8,
  perspective = 1000,
  enableGyroscope = false,
}) => {
  const [reducedMotion, setReducedMotion] = useState(false);
  const layerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const isPointerActiveRef = useRef(false);
  const lastTouchRef = useRef(-GHOST_MOUSE_MS);

  // Styles are written straight to the element, so moving a finger never re-renders React.
  const schedule = useCallback((write: (layer: HTMLDivElement) => void) => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (layerRef.current) write(layerRef.current);
    });
  }, []);

  /** x and y run from -1 (left, top) to 1 (right, bottom). */
  const lean = useCallback(
    (x: number, y: number) =>
      schedule((layer) => {
        layer.dataset.tilting = 'true';
        // Layers inside can slide at their own depth (see .nv-layer).
        layer.style.setProperty('--tilt-x', x.toFixed(3));
        layer.style.setProperty('--tilt-y', y.toFixed(3));
        Object.assign(layer.style, {
          transition: FOLLOW,
          transformOrigin: '50% 50%',
          transform: `rotateX(${(-y * maxTilt).toFixed(2)}deg) rotateY(${(x * maxTilt).toFixed(2)}deg)`,
        });
      }),
    [maxTilt, schedule]
  );

  const resetTilt = useCallback(() => {
    isPointerActiveRef.current = false;
    schedule((layer) => {
      delete layer.dataset.tilting;
      layer.style.setProperty('--tilt-x', '0');
      layer.style.setProperty('--tilt-y', '0');
      Object.assign(layer.style, { transition: SPRING_BACK, transform: 'rotateX(0deg) rotateY(0deg)' });
    });
  }, [schedule]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) resetTilt();
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [resetTilt]);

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
      lean(
        clamp((event.gamma ?? 0) / 30, -1, 1) * 0.6,
        clamp(((event.beta ?? 45) - 45) / 30, -1, 1) * 0.6
      );
    };

    window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [enableGyroscope, lean, reducedMotion]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const updateFromPoint = (clientX: number, clientY: number, target: EventTarget, el: HTMLDivElement) => {
    if (reducedMotion) return;
    // Hold still while somebody is using a field.
    if ((target as Element).closest?.('input, select, textarea')) {
      if (isPointerActiveRef.current) resetTilt();
      return;
    }
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    isPointerActiveRef.current = true;
    lean(
      clamp((clientX - rect.left) / rect.width, 0, 1) * 2 - 1,
      clamp((clientY - rect.top) / rect.height, 0, 1) * 2 - 1
    );
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.timeStamp - lastTouchRef.current < GHOST_MOUSE_MS) return;
    updateFromPoint(e.clientX, e.clientY, e.target, e.currentTarget);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchRef.current = e.timeStamp;
    if (e.touches.length !== 1) return;
    updateFromPoint(e.touches[0].clientX, e.touches[0].clientY, e.target, e.currentTarget);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    // Two fingers means pinch zoom, so let go.
    if (e.touches.length !== 1) {
      resetTilt();
      return;
    }
    updateFromPoint(e.touches[0].clientX, e.touches[0].clientY, e.target, e.currentTarget);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    lastTouchRef.current = e.timeStamp;
    resetTilt();
  };

  return (
    <div
      className={className}
      // 'manipulation' keeps page scroll, sideways card rows and pinch zoom working under the finger.
      style={{ perspective: `${perspective}px`, touchAction: 'manipulation' }}
      onMouseMove={handleMouseMove}
      onMouseLeave={resetTilt}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <div ref={layerRef} className="nv-tilt h-full w-full">
        {children}
      </div>
    </div>
  );
};
