import React, { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Info, Loader2, Minus, Plus, Trash2 } from 'lucide-react';
import { BffError } from '../../lib/bffClient';
import { cutOut, hold, MAX_ZOOM, START, zoomTo, type Crop, type Size } from '../../lib/photoCrop';
import { accountService, type TechnicianPhoto } from '../../services/accountService';
import { AuthNote } from '../auth/AuthFields';
import { Avatar } from '../ui/Avatar';
import { Tray } from '../ui/Tray';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE = 5 * 1024 * 1024;
const SAVED_SIDE = 512;
const pill = 'w-full min-h-[52px] px-6 rounded-full text-lg cursor-pointer inline-flex items-center justify-center gap-2';
const dark = `${pill} nv-push bg-primary hover:bg-primary-hover text-on-primary font-semibold`;
const line = `${pill} border border-hairline hover:border-ink font-medium`;
const plain = 'w-full min-h-[48px] text-lg font-medium underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer';

/** Draws the chosen square as a small JPEG. A new drawing carries no GPS or camera details. */
function toJpeg(image: HTMLImageElement, crop: Crop): string {
  const canvas = document.createElement('canvas');
  canvas.width = SAVED_SIDE;
  canvas.height = SAVED_SIDE;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('This browser cannot prepare the photo.');
  const { left, top, side } = cutOut({ width: image.naturalWidth, height: image.naturalHeight }, crop);
  pen.fillStyle = 'white';
  pen.fillRect(0, 0, SAVED_SIDE, SAVED_SIDE);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(image, left, top, side, side, 0, 0, SAVED_SIDE, SAVED_SIDE);
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
}

interface PhotoEditorProps {
  name: string;
  photo: TechnicianPhoto | null;
  onClose: () => void;
  onSaved: (photo: TechnicianPhoto) => void;
  onRemove: () => void;
}

/** Choose, move and zoom, save. Nothing leaves the phone before "Save photo". */
export const PhotoEditor: React.FC<PhotoEditorProps> = ({ name, photo, onClose, onSaved, onRemove }) => {
  const [step, setStep] = useState<'choose' | 'crop' | 'saving' | 'failed'>('choose');
  const [source, setSource] = useState('');
  const [size, setSize] = useState<Size | null>(null);
  const [crop, setCrop] = useState<Crop>(START);
  const [preview, setPreview] = useState('');
  const [problem, setProblem] = useState('');
  const image = useRef<HTMLImageElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => () => { if (source) URL.revokeObjectURL(source); }, [source]);
  useEffect(() => {
    // Closing the phone's picker sends "cancel" up to the sheet, which would close too.
    const stay = (e: Event) => e.stopPropagation();
    const inputs = [picker.current, camera.current];
    inputs.forEach((input) => input?.addEventListener('cancel', stay));
    return () => inputs.forEach((input) => input?.removeEventListener('cancel', stay));
  }, [step]);

  const choose = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!TYPES.includes(file.type)) return setProblem('Choose a JPG, PNG or WebP photo.');
    if (file.size > MAX_FILE) return setProblem('This photo is over 5 MB. Choose a smaller one.');
    setProblem('');
    setSize(null);
    setCrop(START);
    setSource(URL.createObjectURL(file));
    setStep('crop');
  };

  const send = async (jpeg: string) => {
    setStep('saving');
    try {
      onSaved(await accountService.savePhoto(jpeg));
      onClose();
    } catch (err) {
      setProblem(
        err instanceof BffError && err.status === 401 ? 'You have been logged out. Log in again, then add your photo.'
          : err instanceof BffError && err.status < 500 ? err.message
            : 'Check your internet and try again. Nothing on your account changed.'
      );
      setStep('failed');
    }
  };
  const save = () => {
    if (!image.current || !size) return;
    try {
      const jpeg = toJpeg(image.current, crop);
      setPreview(jpeg);
      void send(jpeg);
    } catch {
      setProblem('This photo could not be prepared. Choose another one.');
      setStep('choose');
    }
  };

  const move = (dx: number, dy: number, zoom = 1) =>
    setCrop((c) => {
      if (!size) return c;
      const zoomed = zoomTo(size, c, c.zoom * zoom);
      return hold(size, { ...zoomed, x: zoomed.x + dx, y: zoomed.y + dy });
    });
  const drag = (e: React.PointerEvent) => {
    const from = fingers.current.get(e.pointerId);
    if (!from || !stage.current) return;
    const all = fingers.current;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...all].find(([id]) => id !== e.pointerId)?.[1];
    const gap = (p: { x: number; y: number }) => (other ? Math.hypot(p.x - other.x, p.y - other.y) : 0);
    // The square is 80% of the stage. With two fingers each one moves the photo by half.
    const unit = stage.current.clientWidth * 0.8 * (other ? 2 : 1);
    move((now.x - from.x) / unit, (now.y - from.y) / unit, other && gap(from) > 0 ? gap(now) / gap(from) : 1);
    all.set(e.pointerId, now);
  };
  const lift = (e: React.PointerEvent) => void fingers.current.delete(e.pointerId);
  const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.03], ArrowDown: [0, 0.03] };
  const side = size ? Math.min(size.width, size.height) : 1;
  const has = Boolean(photo && photo.state !== 'none' && photo.url);

  return (
    <Tray narrow title={step === 'crop' ? 'Move and zoom' : 'Profile photo'} onClose={onClose}>
      {step === 'choose' && (
        <div className="space-y-3">
          <Avatar name={name} url={photo?.url} className="w-[148px] h-[148px] mx-auto text-[52px]" />
          <p className="text-lg text-ink-secondary leading-snug">Use a clear photo of yourself. Customers may see it after a job is assigned to you.</p>
          <p className="text-lg text-ink-secondary leading-snug">JPG, PNG or WebP, up to 5 MB.</p>
          {problem && <AuthNote tone="error">{problem}</AuthNote>}
          <input ref={picker} type="file" accept={TYPES.join(',')} onChange={choose} hidden />
          <input ref={camera} type="file" accept={TYPES.join(',')} capture="user" onChange={choose} hidden />
          <button type="button" className={dark} onClick={() => picker.current?.click()}><ImageIcon className="w-5 h-5" aria-hidden="true" />Choose a photo</button>
          <button type="button" className={`${line} [@media(pointer:fine)]:hidden`} onClick={() => camera.current?.click()}><Camera className="w-5 h-5" aria-hidden="true" />Take a photo</button>
          {has && <button type="button" className={line} onClick={onRemove}><Trash2 className="w-5 h-5" aria-hidden="true" />Remove photo</button>}
          <button type="button" className={plain} onClick={onClose}>Cancel</button>
        </div>
      )}

      {step === 'crop' && (
        <div>
          <div
            ref={stage}
            tabIndex={0}
            role="group"
            aria-label="Photo position. Use the arrow keys to move it."
            className="relative w-full max-w-[335px] aspect-square mx-auto overflow-hidden rounded-[20px] bg-surface-subtle cursor-move touch-none select-none"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
            onPointerMove={drag}
            onPointerUp={lift}
            onPointerCancel={lift}
            onKeyDown={(e) => {
              const by = ARROWS[e.key];
              if (by) { e.preventDefault(); move(...by); }
            }}
          >
            <img
              ref={image}
              src={source}
              alt="Your photo"
              draggable={false}
              onLoad={(e) => setSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
              onError={() => { setProblem('This photo could not be opened. Choose another one.'); setStep('choose'); }}
              className="absolute max-w-none pointer-events-none"
              style={size ? {
                width: `${(size.width / side) * crop.zoom * 80}%`,
                height: `${(size.height / side) * crop.zoom * 80}%`,
                left: `${50 + crop.x * 80}%`,
                top: `${50 + crop.y * 80}%`,
                transform: 'translate(-50%, -50%)',
              } : { opacity: 0 }}
            />
            <span aria-hidden="true" className="absolute inset-[10%] border-2 border-white shadow-[0_0_0_999px_rgb(0_0_0/0.45)] pointer-events-none">
              <span className="absolute inset-0 rounded-full ring-2 ring-white" />
            </span>
          </div>
          <p className="mt-3 text-lg text-center text-ink-secondary leading-snug">Drag to move. Pinch or use the slider to zoom.</p>
          <div className="mt-2 flex items-center gap-2">
            <button type="button" aria-label="Zoom out" className="w-11 h-11 grid place-items-center shrink-0 cursor-pointer" onClick={() => move(0, 0, 1 / 1.2)}><Minus className="w-6 h-6" aria-hidden="true" /></button>
            <input
              type="range" aria-label="Zoom" min={1} max={MAX_ZOOM} step={0.01} value={crop.zoom} disabled={!size}
              onChange={(e) => size && setCrop((c) => zoomTo(size, c, Number(e.target.value)))}
              className="flex-1 min-w-0 h-11 accent-ink cursor-pointer"
            />
            <button type="button" aria-label="Zoom in" className="w-11 h-11 grid place-items-center shrink-0 cursor-pointer" onClick={() => move(0, 0, 1.2)}><Plus className="w-6 h-6" aria-hidden="true" /></button>
          </div>
          <button type="button" className={plain} onClick={() => setCrop(START)}>Reset</button>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <button type="button" className={line} onClick={() => setStep('choose')}>Cancel</button>
            <button type="button" className={`${dark} disabled:opacity-40`} disabled={!size} onClick={save}>Save photo</button>
          </div>
        </div>
      )}

      {(step === 'saving' || step === 'failed') && (
        <div className="space-y-4">
          <Avatar name={name} url={`data:image/jpeg;base64,${preview}`} className="w-[148px] h-[148px] mx-auto text-[52px]" />
          {step === 'saving' ? (
            <>
              <p role="status" className="flex items-center justify-center gap-2 text-xl font-semibold"><Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />Saving your photo…</p>
              <span aria-hidden="true" className="block h-1.5 rounded-full bg-hairline overflow-hidden"><span className="block h-full w-2/3 rounded-full bg-primary animate-pulse" /></span>
            </>
          ) : (
            <>
              <div role="alert" className="text-center">
                <p className="flex items-center justify-center gap-2 text-xl font-semibold"><Info className="w-6 h-6" aria-hidden="true" />Your photo was not saved</p>
                <p className="mt-2 text-lg text-ink-secondary leading-snug">{problem}</p>
              </div>
              <button type="button" className={dark} onClick={() => void send(preview)}>Try again</button>
              <button type="button" className={plain} onClick={onClose}>Cancel</button>
            </>
          )}
        </div>
      )}
    </Tray>
  );
};
