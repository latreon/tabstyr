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
// Plucked notes one octave above the pad, eight per chord.
const ARPEGGIO_STEP_SECONDS = CHORD_SECONDS / 8;
// One mood per slide: pitch shift in semitones, melody order, filter brightness in Hz, kick drum steps.
const MOODS = [
  { semitones: 0, steps: [0, 1, 2, 1, 0, 2, 1, 2], brightness: 1700, kickSteps: [] as number[] },
  { semitones: 5, steps: [2, 1, 0, 1, 2, 1, 0, 1], brightness: 2400, kickSteps: [0, 4] },
  { semitones: -3, steps: [0, 2, 0, 2, 1, 2, 1, 2], brightness: 1200, kickSteps: [0] },
  { semitones: 7, steps: [0, 1, 2, 2, 1, 0, 0, 2], brightness: 3000, kickSteps: [0, 3, 4, 6] },
  { semitones: 2, steps: [2, 0, 1, 0, 2, 0, 1, 0], brightness: 2000, kickSteps: [0, 4, 6] },
];
let mood = MOODS[0];
let filter: BiquadFilterNode | null = null;
let chordIndex = 0;
let noise: AudioBuffer | null = null;

export const isPlaying = ref(false);

let context: AudioContext | null = null;
let master: GainNode | null = null;
let loopTimer: number | undefined;

function playNote(frequency: number, start: number, duration: number, peak: number, type: OscillatorType, attackSeconds = Math.min(1.2, duration / 2)): void {
  if (!context || !filter) return;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(peak, start + attackSeconds);
  envelope.gain.linearRampToValueAtTime(0, start + duration);
  oscillator.connect(envelope).connect(filter);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

function playKick(start: number): void {
  if (!context || !master) return;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  oscillator.frequency.setValueAtTime(120, start);
  oscillator.frequency.exponentialRampToValueAtTime(45, start + 0.12);
  envelope.gain.setValueAtTime(0.8, start);
  envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
  oscillator.connect(envelope).connect(master);
  oscillator.start(start);
  oscillator.stop(start + 0.4);
}

function playShaker(start: number, peak: number): void {
  if (!context || !master || !noise) return;
  const source = context.createBufferSource();
  source.buffer = noise;
  const highpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 7000;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(peak, start);
  envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.07);
  source.connect(highpass).connect(envelope).connect(master);
  source.start(start, Math.random());
  source.stop(start + 0.1);
}

function scheduleChord(chordStart: number): void {
  const pitch = 2 ** (mood.semitones / 12);
  const [bass, ...pad] = PROGRESSION[chordIndex % PROGRESSION.length].map((frequency) => frequency * pitch);
  chordIndex++;
  pad.forEach((frequency) => {
    // Two slightly detuned voices make the pad sound wider.
    playNote(frequency * 0.997, chordStart, CHORD_SECONDS + 1, 0.09, 'triangle');
    playNote(frequency * 1.003, chordStart, CHORD_SECONDS + 1, 0.09, 'sawtooth');
  });
  // Soft pulse on beats 1 and 3 of each chord.
  playNote(bass, chordStart, 1.6, 0.5, 'sine');
  playNote(bass, chordStart + CHORD_SECONDS / 2, 1.6, 0.35, 'sine');
  mood.steps.forEach((padIndex, stepIndex) => {
    const stepStart = chordStart + stepIndex * ARPEGGIO_STEP_SECONDS;
    playNote(pad[padIndex] * 2, stepStart, 0.9, 0.13, 'sine', 0.02);
    if (!mood.kickSteps.length) return;
    if (mood.kickSteps.includes(stepIndex)) playKick(stepStart);
    playShaker(stepStart + ARPEGGIO_STEP_SECONDS / 2, 0.18);
    playShaker(stepStart, 0.07);
  });
}

// Each slide gets its own key, melody and brightness, plus a short chime when it opens.
export function setSlideMood(slideIndex: number): void {
  mood = MOODS[slideIndex % MOODS.length];
  if (!context || !filter) return;
  const now = context.currentTime;
  filter.frequency.setTargetAtTime(mood.brightness, now, 0.4);
  const chime = 523.25 * 2 ** (mood.semitones / 12);
  playNote(chime, now, 1.2, 0.22, 'sine', 0.01);
  playNote(chime * 1.5, now + 0.09, 1.4, 0.16, 'sine', 0.01);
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
  filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = mood.brightness;
  master = audioContext.createGain();
  master.gain.setValueAtTime(0, audioContext.currentTime);
  master.gain.linearRampToValueAtTime(VOLUME, audioContext.currentTime + FADE_IN_SECONDS);
  filter.connect(master).connect(audioContext.destination);
  // Feedback echo gives the notes a soft tail.
  const echo = audioContext.createDelay();
  echo.delayTime.value = ARPEGGIO_STEP_SECONDS * 1.5;
  const echoFeedback = audioContext.createGain();
  echoFeedback.gain.value = 0.3;
  filter.connect(echo).connect(echoFeedback).connect(echo);
  echoFeedback.connect(master);
  // Decaying noise is the impulse for a hall reverb, and the same noise feeds the shaker.
  const reverbSeconds = 2.5;
  noise = audioContext.createBuffer(2, audioContext.sampleRate * reverbSeconds, audioContext.sampleRate);
  const impulse = audioContext.createBuffer(2, noise.length, audioContext.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const noiseSamples = noise.getChannelData(channel);
    const impulseSamples = impulse.getChannelData(channel);
    for (let sample = 0; sample < noise.length; sample++) {
      noiseSamples[sample] = Math.random() * 2 - 1;
      impulseSamples[sample] = noiseSamples[sample] * (1 - sample / noise.length) ** 3;
    }
  }
  const reverb = audioContext.createConvolver();
  reverb.buffer = impulse;
  const reverbLevel = audioContext.createGain();
  reverbLevel.gain.value = 0.5;
  filter.connect(reverb).connect(reverbLevel).connect(master);
  let nextChordStart = audioContext.currentTime + 0.1;
  scheduleChord(nextChordStart);
  loopTimer = window.setInterval(() => {
    if (audioContext.state !== 'running') return;
    // A late timer would start the chord in the past and bunch its notes together.
    nextChordStart = Math.max(nextChordStart + CHORD_SECONDS, audioContext.currentTime + 0.05);
    scheduleChord(nextChordStart);
  }, CHORD_SECONDS * 1000);
  isPlaying.value = true;
}

export function stopMusic(): void {
  const closing = context;
  if (!closing) return;
  context = null;
  filter = null;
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
