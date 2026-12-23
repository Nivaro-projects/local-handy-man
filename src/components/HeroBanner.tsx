import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  const swipeFrom = useRef<number | null>(null);

  const go = useCallback((to: number) => setIndex((to + COUNT) % COUNT), []);

  useEffect(() => onWash(HERO_SLIDES[index].wash), [index, onWash]);

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setTimeout(() => go(index + 1), HOLD_MS);
    return () => window.clearTimeout(id);
  }, [index, paused, go]);

  const handleTouchEnd = (e: React.TouchEvent) => {
    const from = swipeFrom.current;
    swipeFrom.current = null;
    if (from === null) return;
    const moved = e.changedTouches[0].clientX - from;
    if (Math.abs(moved) > 50) go(index + (moved < 0 ? 1 : -1));
  };

  return (
    <div
        role="group"
        aria-roledescription="carousel"
        aria-label="Highlights"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={() => setPaused(false)}
        onTouchStart={(e) => {
          swipeFrom.current = e.touches.length === 1 ? e.touches[0].clientX : null;
        }}
        onTouchEnd={handleTouchEnd}
        className="relative"
      >
      <Tilt3D maxTilt={6}>
      <div
        className="relative h-[480px] sm:h-[460px] lg:h-[480px] xl:h-[500px] rounded-[28px] overflow-hidden"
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
                transform: `translateX(${active ? 0 : offset === COUNT - 1 ? -100 : 100}%)`,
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
                <button
                  type="button"
                  onClick={() => (slide.category ? onSelectService(slide.category) : onStartBooking())}
                  className={`mt-6 h-12 px-7 rounded-full text-[17px] font-medium cursor-pointer transition-colors self-start ${
                    slide.light ? 'bg-[#1D1D1F] text-white hover:bg-[#3A3A3C]' : 'bg-[#FFFFFF] text-[#1D1D1F] hover:bg-[#E8E8ED]'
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
        <div className="absolute z-10 right-2 bottom-5 sm:right-auto sm:left-7 sm:bottom-4 flex">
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
