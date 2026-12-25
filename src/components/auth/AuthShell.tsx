import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { HomeLogo } from '../ui/HomeLogo';
import { Tilt3D } from '../ui/Tilt3D';
import { playSound, setSoundMuted, useSoundMuted } from '../../lib/uiSound';

const SCENES = {
  customer: {
    src: '/images/login/customer.webp',
    alt: 'Open front door of a home, with a tool bag on the step and a white kolam on the floor',
    focus: 'object-[50%_78%]',
    title: 'You see the price before any work starts',
    text: 'Electricians and plumbers for homes in and around Chirala',
  },
  technician: {
    src: '/images/login/technician.webp',
    alt: 'Pliers, tester, cable, switch, pipe wrench and tap laid out on concrete',
    focus: 'object-[50%_18%]',
    title: 'Bring your tools. We bring the requests.',
    text: 'For electricians and plumbers in Chirala',
  },
  admin: {
    src: '/images/login/admin.webp',
    alt: 'Labelled keys on hooks above a desk with a notebook and a telephone',
    focus: 'object-[50%_70%]',
    title: 'Every home visit starts at this desk',
    text: 'Bookings, technicians and support',
  },
};

interface AuthShellProps {
  scene: keyof typeof SCENES;
  children: React.ReactNode;
  /** Link or line at the foot of the form. */
  footer?: React.ReactNode;
  /** Shows the photo above the form on phones as well. */
  photoOnPhone?: boolean;
  /** For password reset screens, where the logo has to reload the page to leave. */
  reloadHome?: boolean;
}

/** One layout for every log in screen: the form on the left, one photograph on the right. */
export const AuthShell: React.FC<AuthShellProps> = ({ scene, children, footer, photoOnPhone, reloadHome }) => {
  const muted = useSoundMuted();
  const { src, alt, focus, title, text } = SCENES[scene];

  const handleInput = (e: React.FormEvent) => {
    const type = (e.nativeEvent as InputEvent).inputType ?? '';
    playSound(type.startsWith('delete') ? 'erase' : 'key');
  };
  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('.nv-push:not(:disabled)')) playSound('press');
  };

  return (
    <div
      className="nv-site auth-screen min-h-screen w-full bg-surface text-ink grid grid-cols-1 lg:grid-cols-2"
      onInput={handleInput}
      onPointerDown={handlePointerDown}
    >
      <div className="flex flex-col px-5 sm:px-10 xl:px-16 pt-5 sm:pt-8 pb-8 min-w-0">
        <div className="flex items-center justify-between">
          <HomeLogo reload={reloadHome} />
          <button
            type="button"
            onClick={() => {
              setSoundMuted(!muted);
              if (muted) playSound('press');
            }}
            aria-pressed={!muted}
            className="h-11 px-3 -mr-3 inline-flex items-center gap-2 rounded-full text-base text-ink-secondary hover:text-ink transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5" aria-hidden="true" /> : <Volume2 className="w-5 h-5" aria-hidden="true" />}
            {muted ? 'Sound off' : 'Sound on'}
          </button>
        </div>

        {photoOnPhone && (
          <img
            src={src}
            alt={alt}
            width={1200}
            height={1600}
            className={`lg:hidden mt-6 w-full h-[38svh] rounded-[28px] object-cover ${focus}`}
          />
        )}

        <main className="my-auto w-full max-w-[26rem] mx-auto py-8 sm:py-12">{children}</main>

        {footer && <div className="w-full max-w-[26rem] mx-auto text-base text-ink-secondary">{footer}</div>}
      </div>

      <figure className="hidden lg:flex flex-col sticky top-0 h-screen p-5 pl-0">
        <Tilt3D maxTilt={3} perspective={1400} className="flex-1 min-h-0">
          <div className="h-full rounded-[32px] overflow-hidden bg-surface-subtle">
            <img src={src} alt={alt} width={1200} height={1600} className={`nv-scene w-full h-full object-cover ${focus}`} />
          </div>
        </Tilt3D>
        <figcaption className="pt-5 pb-2 px-2">
          <p className="text-2xl xl:text-[28px] font-semibold leading-tight">{title}</p>
          <p className="mt-1 text-lg text-ink-secondary">{text}</p>
        </figcaption>
      </figure>
    </div>
  );
};
