import { useSyncExternalStore } from 'react';

/**
 * Small sounds for the login screens, made in the browser. No audio files, so nothing to download
 * and nothing for the security policy to allow. Silent until somebody touches the page.
 */
export type UiSound = 'key' | 'erase' | 'press' | 'reveal' | 'hide' | 'done' | 'error';

const STORAGE_KEY = 'nivaro_sound';
const listeners = new Set<() => void>();
let ctx: AudioContext | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'off';
  } catch {
    return false;
  }
}

export function setSoundMuted(next: boolean) {
  muted = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? 'off' : 'on');
  } catch {
    // Private mode: the choice lasts until the page closes.
  }
  listeners.forEach((l) => l());
}

export function useSoundMuted(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => muted,
    () => true
  );
}

function tone(ac: AudioContext, freq: number, at: number, length: number, peak: number, type: OscillatorType = 'sine') {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.72, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ac.destination);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

export function playSound(sound: UiSound) {
  if (muted || typeof AudioContext === 'undefined') return;
  // Browsers only allow sound after a touch, click or key press.
  if (!ctx) {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    ctx = new AudioContext();
  }
  const ac = ctx;
  if (ac.state === 'suspended') void ac.resume().catch(() => {});
  const t = ac.currentTime + 0.005;
  switch (sound) {
    case 'key':
      return tone(ac, 1500 + Math.random() * 260, t, 0.022, 0.022, 'triangle');
    case 'erase':
      return tone(ac, 760, t, 0.03, 0.022, 'triangle');
    case 'press':
      return tone(ac, 210, t, 0.07, 0.07);
    case 'reveal':
      return [0, 1, 2, 3].forEach((i) => tone(ac, 900 + i * 190, t + i * 0.035, 0.05, 0.018));
    case 'hide':
      return [0, 1, 2, 3].forEach((i) => tone(ac, 1470 - i * 190, t + i * 0.035, 0.05, 0.018));
    case 'done':
      tone(ac, 660, t, 0.16, 0.03);
      return tone(ac, 990, t + 0.08, 0.22, 0.03);
    case 'error':
      return tone(ac, 260, t, 0.16, 0.05);
  }
}
