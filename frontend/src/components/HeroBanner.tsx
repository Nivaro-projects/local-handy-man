import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ServiceCategory } from '../types';
import { Tilt3D } from './ui/Tilt3D';

interface Prop {
  src: string;
  /** Position and size. Phones first, then the wide banner. */
  className: string;
  /** Pixels it slides against the pointer. Bigger means closer to you. */
  depth: number;
  delay: number;
}

export interface HeroSlide {
  key: string;
  title: string;
  text: string;
  /** Banner colour, and the paler shade that spreads behind the whole hero. */
  ground: string;
  wash: string;
  light?: boolean;
  category?: ServiceCategory;
  photo?: { src: string; alt: string; position: string };
  props: Prop[];
}

// eslint-disable-next-line react-refresh/only-export-components
export const HERO_SLIDES: HeroSlide[] = [
  {
    key: 'approve',
    title: 'You approve the price before any work starts',
    text: 'The technician checks the fault first, then gives you a quote.',
    ground: '#F5F5F7',
    wash: 'var(--color-wash-approve)',
    light: true,
    props: [
      { src: '/images/hero/drill.webp', depth: 16, delay: 120, className: 'h-[48%] right-[4%] top-[2%] sm:h-[96%] sm:top-auto sm:bottom-0 sm:right-[-2%]' },
    ],
  },
  {
    key: 'electrical',
    title: 'Switch sparking? Power tripping?',
    text: 'Book an electrician for a visit at home.',
    ground: '#1E407A',
    wash: 'var(--color-wash-electrical)',
    category: 'Electrical Repairs',
    props: [
      { src: '/images/hero/mcb.webp', depth: -12, delay: 260, className: 'w-[34%] max-w-[125px] right-[7%] top-[4%] sm:max-w-none sm:w-[25%] sm:right-[5%] sm:top-[9%]' },
      { src: '/images/hero/switch.webp', depth: 22, delay: 120, className: 'w-[62%] max-w-[240px] left-[6%] top-[23%] sm:max-w-none sm:w-[40%] sm:left-auto sm:right-[15%] sm:top-[47%]' },
    ],
  },
  {
    key: 'electrician',
    title: 'An electrician who comes to you',
    text: 'Approved by our team before taking any job.',
    ground: '#6F7683',
    wash: 'var(--color-wash-electrical)',
    category: 'Electrical Repairs',
    photo: { src: '/images/home/electrical.webp', alt: 'Electrician working on a wall switchboard', position: 'object-[50%_30%]' },
    props: [],
  },
  {
    key: 'plumbing',
    title: 'Tap dripping? Pipe leaking?',
    text: 'Book a plumber for a visit at home.',
    ground: '#2B78AD',
    wash: 'var(--color-wash-plumbing)',
    category: 'Plumbing Repairs',
    props: [
      { src: '/images/hero/leak.webp', depth: -12, delay: 260, className: 'w-[40%] max-w-[165px] right-[5%] top-[9%] sm:max-w-none sm:w-[27%] sm:right-[4%] sm:top-[10%]' },
      { src: '/images/hero/tap.webp', depth: 22, delay: 120, className: 'w-[40%] max-w-[150px] left-[10%] top-[6%] sm:max-w-none sm:w-[29%] sm:left-auto sm:right-[27%] sm:top-[22%]' },
    ],
  },
  {
    key: 'plumber',
    title: 'Pay after the job is done',
    text: 'No advance payment, for any repair.',
    ground: '#7C8790',
    wash: 'var(--color-wash-plumbing)',
    category: 'Plumbing Repairs',
    photo: { src: '/images/home/plumbing.webp', alt: 'Plumber fixing a kitchen tap', position: 'object-[50%_35%]' },
    props: [],
  },
];

const HOLD_MS = 5500;
const COUNT = HERO_SLIDES.length;
/** Sideways pixels before a press counts as a drag and not a click. */
const DRAG_START = 6;
/** Let go past this share of the width, or at this speed (px per ms), and the next slide comes in. */
const DRAG_FAR = 0.18;
const DRAG_FLICK = 0.35;
const SETTLE_MS = 480;

interface HeroBannerProps {
  onSelectService: (category: ServiceCategory) => void;
  onStartBooking: () => void;
  /** Lets the page colour behind the banner follow the slide. */
  onWash: (wash: string) => void;
}

/** Slides push sideways. Inside each one the words and objects arrive one after another, then drift. */
export const HeroBanner: React.FC<HeroBannerProps> = ({ onSelectService, onStartBooking, onWash }) => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  /** The slide that was pulled in by hand, if the current one was. */
  const [byHand, setByHand] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; moving: boolean; lastX: number; lastT: number; speed: number } | null>(null);
  const justDragged = useRef(false);
  const settleTimer = useRef<number | undefined>(undefined);

  const go = useCallback((to: number, hand = false) => {
    const next = (to + COUNT) % COUNT;
    setByHand(hand ? next : null);
    setIndex(next);
  }, []);

  useEffect(() => onWash(HERO_SLIDES[index].wash), [index, onWash]);

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setTimeout(() => go(index + 1), HOLD_MS);
    return () => window.clearTimeout(id);
  }, [index, paused, go]);

  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  // Sideways scroll on a trackpad moves one slide. React's own wheel listener cannot stop the page's back gesture.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let sum = 0;
    let quietUntil = 0;
    let lastT = 0;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (e.timeStamp - lastT > 200) sum = 0;
      lastT = e.timeStamp;
      if (e.timeStamp < quietUntil) return;
      sum += e.deltaX;
      if (Math.abs(sum) < 60) return;
      quietUntil = e.timeStamp + 700;
      go(index + (sum > 0 ? 1 : -1));
      sum = 0;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [index, go]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    justDragged.current = false;
    if (e.button !== 0 || !e.isPrimary || (e.target as Element).closest('[data-no-drag]')) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, moving: false, lastX: e.clientX, lastT: e.timeStamp, speed: 0 };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.moving) {
      if (Math.abs(dx) < DRAG_START || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
      d.moving = true;
      window.clearTimeout(settleTimer.current);
      e.currentTarget.setPointerCapture(e.pointerId);
      delete e.currentTarget.dataset.settling;
      e.currentTarget.dataset.dragging = '';
      setPaused(true);
    }
    const dt = e.timeStamp - d.lastT;
    if (dt > 0) d.speed = d.speed * 0.4 + ((e.clientX - d.lastX) / dt) * 0.6;
    d.lastX = e.clientX;
    d.lastT = e.timeStamp;
    const width = e.currentTarget.offsetWidth;
    d.dx = Math.max(-width, Math.min(width, dx));
    e.currentTarget.style.setProperty('--drag', `${d.dx}px`);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moving) return;
    const el = e.currentTarget;
    justDragged.current = true;
    delete el.dataset.dragging;
    el.dataset.settling = '';
    el.style.setProperty('--drag', '0px');
    settleTimer.current = window.setTimeout(() => delete el.dataset.settling, SETTLE_MS);
    // A finger has no "leave" that would start the timer again.
    if (e.pointerType !== 'mouse') setPaused(false);
    if (e.type === 'pointercancel') return;
    // Holding still before letting go means the speed is old.
    const speed = e.timeStamp - d.lastT > 80 ? 0 : d.speed;
    const flick = Math.abs(speed) > DRAG_FLICK && Math.sign(speed) === Math.sign(d.dx);
    if (flick || Math.abs(d.dx) > el.offsetWidth * DRAG_FAR) go(index + (d.dx < 0 ? 1 : -1), true);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    go(index + (e.key === 'ArrowRight' ? 1 : -1));
  };

  const arrowClass = `hidden sm:flex absolute z-10 bottom-4 w-11 h-11 items-center justify-center rounded-full cursor-pointer transition-colors ${
    HERO_SLIDES[index].light ? 'bg-black/[0.07] text-[#101012] hover:bg-black/[0.14]' : 'bg-black/25 text-white hover:bg-black/40'
  }`;

  return (
    <div
        ref={root}
        role="group"
        aria-roledescription="carousel"
        aria-label="Highlights"
        data-by-hand={byHand === index || undefined}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={() => setPaused(false)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onKeyDown={handleKeyDown}
        onClickCapture={(e) => {
          // Letting go over "Book now" after a drag is not a press.
          if (!justDragged.current) return;
          justDragged.current = false;
          e.preventDefault();
          e.stopPropagation();
        }}
        onDragStart={(e) => e.preventDefault()}
        className="nv-banner relative"
      >
      <Tilt3D maxTilt={6}>
      {/* isolate: without it, half the banner ignores clicks while it leans (Chrome). */}
      <div
        className="relative isolate h-[480px] sm:h-[460px] lg:h-[480px] xl:h-[500px] rounded-[28px] overflow-hidden"
        style={{ backgroundColor: HERO_SLIDES[index].ground }}
      >
        {HERO_SLIDES.map((slide, i) => {
          // 0 is showing, 1 waits on the right, COUNT - 1 has just left on the left. The rest are parked.
          const offset = (i - index + COUNT) % COUNT;
          const active = offset === 0;
          const parked = !active && offset !== 1 && offset !== COUNT - 1;
          return (
            <div
              key={slide.key}
              data-active={active || undefined}
              aria-hidden={!active}
              inert={!active}
              className={`nv-slide absolute inset-0 ${slide.light ? 'text-[#101012]' : 'text-white'} ${parked ? 'invisible' : ''}`}
              style={{
                backgroundColor: slide.ground,
                // The far half waits on the left, so either neighbour is in place before a finger pulls it.
                transform: `translateX(calc(${active ? 0 : offset < COUNT / 2 ? 100 : -100}% + var(--drag, 0px)))`,
                transition: parked ? 'none' : undefined,
              }}
            >
              {slide.photo && (
                <>
                  <img
                    src={slide.photo.src}
                    alt={slide.photo.alt}
                    width={1152}
                    height={864}
                    loading="lazy"
                    draggable={false}
                    className={`nv-photo absolute inset-0 w-full h-full object-cover ${slide.photo.position}`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                </>
              )}
              {slide.props.map((prop) => (
                <div
                  key={prop.src}
                  className={`nv-layer absolute ${prop.className}`}
                  style={{ '--depth': `${prop.depth}px` } as React.CSSProperties}
                >
                  <div className="nv-rise h-full" style={{ animationDelay: `${prop.delay}ms` }}>
                    <img
                      src={prop.src}
                      alt=""
                      loading={i === 0 ? 'eager' : 'lazy'}
                      className={`block ${prop.src.includes('drill') ? 'h-full w-auto max-w-none' : 'nv-drift w-full h-auto'}`}
                      style={{ animationDelay: `${-prop.delay * 9}ms` }}
                    />
                  </div>
                </div>
              ))}
              {!slide.photo && (
                <div
                  className="sm:hidden absolute inset-x-0 bottom-0 h-[47%]"
                  style={{ backgroundColor: slide.ground }}
                />
              )}
              <div
                className={`absolute left-0 bottom-0 p-5 sm:p-8 w-full ${
                  slide.photo ? 'sm:max-w-md sm:pb-14' : 'sm:max-w-[50%] sm:top-0 sm:flex sm:flex-col sm:justify-center'
                }`}
              >
                <h2 aria-label={slide.title} className="text-[30px] sm:text-[38px] xl:text-[46px] font-semibold leading-[1.06] tracking-[-0.025em] text-balance">
                  {slide.title.split(' ').map((word, w) => (
                    <span key={w} aria-hidden="true" className="nv-word inline-block" style={{ animationDelay: `${220 + w * 70}ms` }}>
                      {word}
                      {'\u00A0'}
                    </span>
                  ))}
                </h2>
                <p className="nv-word mt-2 text-base sm:text-lg leading-snug" style={{ animationDelay: '720ms' }}>
                  {slide.text}
                </p>
                {/* rgb() on purpose: dark mode recolours the #1D1D1F text class to white, and this button stays white. */}
                <button
                  type="button"
                  onClick={() => (slide.category ? onSelectService(slide.category) : onStartBooking())}
                  className={`mt-6 h-12 px-7 rounded-full text-[17px] font-medium cursor-pointer transition-colors self-start ${
                    slide.light ? 'bg-[#1D1D1F] text-white hover:bg-[#3A3A3C]' : 'bg-[#FFFFFF] text-[rgb(29,29,31)] hover:bg-[#E8E8ED]'
                  }`}
                >
                  Book now
                </button>
              </div>
            </div>
          );
        })}

      </div>
      </Tilt3D>

        {/* Outside the tilt, so the small targets stay still under the pointer. */}
        <button type="button" data-no-drag onClick={() => go(index - 1)} aria-label="Previous highlight" className={`${arrowClass} right-[72px]`}>
          <ChevronLeft className="w-6 h-6" aria-hidden="true" />
        </button>
        <button type="button" data-no-drag onClick={() => go(index + 1)} aria-label="Next highlight" className={`${arrowClass} right-5`}>
          <ChevronRight className="w-6 h-6" aria-hidden="true" />
        </button>
        <div data-no-drag className="absolute z-10 right-2 bottom-5 sm:right-auto sm:left-7 sm:bottom-4 flex">
          {HERO_SLIDES.map((slide, i) => (
            <button
              key={slide.key}
              type="button"
              onClick={() => go(i)}
              aria-label={`Show highlight ${i + 1} of ${COUNT}`}
              aria-current={i === index}
              className="group h-8 px-1 flex items-center cursor-pointer"
            >
              <span
                className={`block h-1.5 rounded-full transition-[width,opacity] duration-300 ${i === index ? 'w-6' : 'w-1.5 opacity-45 group-hover:opacity-80'} ${
                  HERO_SLIDES[index].light ? 'bg-[#101012]' : 'bg-[#FFFFFF]'
                }`}
              />
            </button>
          ))}
        </div>
    </div>
  );
};
