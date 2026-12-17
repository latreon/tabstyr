import { ref } from 'vue';

// Generated in the browser with Web Audio, so the Wrapped page stays at zero network requests.
const VOLUME = 0.15;
const FADE_IN_SECONDS = 1.5;
const FADE_OUT_SECONDS = 0.8;
const CHORD_SECONDS = 4;
// I-V-vi-IV in C major: pad notes in Hz, bass root first.
const PROGRESSION = [
  [65.41, 261.63, 329.63, 392.0],
  [98.0, 246.94, 293.66, 392.0],
  [110.0, 261.63, 329.63, 440.0],
  [87.31, 261.63, 349.23, 440.0],
];
const LOOP_SECONDS = PROGRESSION.length * CHORD_SECONDS;

export const isPlaying = ref(false);

let context: AudioContext | null = null;
let master: GainNode | null = null;
let loopTimer: number | undefined;

function playNote(frequency: number, start: number, duration: number, peak: number, type: OscillatorType): void {
  if (!context || !master) return;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(peak, start + Math.min(1.2, duration / 2));
  envelope.gain.linearRampToValueAtTime(0, start + duration);
  oscillator.connect(envelope).connect(master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

function scheduleLoop(loopStart: number): void {
  PROGRESSION.forEach(([bass, ...pad], chordIndex) => {
    const chordStart = loopStart + chordIndex * CHORD_SECONDS;
    pad.forEach((frequency) => playNote(frequency, chordStart, CHORD_SECONDS + 1, 0.16, 'triangle'));
    // Soft pulse on beats 1 and 3 of each chord.
    playNote(bass, chordStart, 1.6, 0.5, 'sine');
    playNote(bass, chordStart + CHORD_SECONDS / 2, 1.6, 0.35, 'sine');
  });
}

export async function startMusic(): Promise<void> {
  if (context || typeof AudioContext === 'undefined') return;
  const audioContext = new AudioContext();
  context = audioContext;
  try {
    await audioContext.resume();
  } catch {
    // Autoplay blocked: stay off.
  }
  if (context !== audioContext) return;
  if (audioContext.state !== 'running') {
    stopMusic();
    return;
  }
  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  master = audioContext.createGain();
  master.gain.setValueAtTime(0, audioContext.currentTime);
  master.gain.linearRampToValueAtTime(VOLUME, audioContext.currentTime + FADE_IN_SECONDS);
  master.connect(filter).connect(audioContext.destination);
  let nextLoopStart = audioContext.currentTime + 0.1;
  scheduleLoop(nextLoopStart);
  loopTimer = window.setInterval(() => {
    nextLoopStart += LOOP_SECONDS;
    scheduleLoop(nextLoopStart);
  }, LOOP_SECONDS * 1000);
  isPlaying.value = true;
}

export function stopMusic(): void {
  const closing = context;
  if (!closing) return;
  context = null;
  window.clearInterval(loopTimer);
  isPlaying.value = false;
  if (master) {
    master.gain.cancelScheduledValues(closing.currentTime);
    master.gain.setValueAtTime(master.gain.value, closing.currentTime);
    master.gain.linearRampToValueAtTime(0, closing.currentTime + FADE_OUT_SECONDS);
    master = null;
  }
  window.setTimeout(() => void closing.close(), FADE_OUT_SECONDS * 1000 + 100);
}
