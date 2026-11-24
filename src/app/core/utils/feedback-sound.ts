/**
 * Short beeps for the check-in desk, made with the Web Audio API
 * (no sound files to download). Staff can keep their eyes on the line
 * instead of the screen: two high beeps = OK, one low buzz = problem.
 */
export type Cue = 'success' | 'warning' | 'error';

interface Tone {
  notes: number[]; // frequencies in Hz, played one after another
  wave: OscillatorType;
  length: number; // seconds per note
}

const TONES: Record<Cue, Tone> = {
  success: { notes: [880, 1320], wave: 'sine', length: 0.12 },
  warning: { notes: [587, 587], wave: 'triangle', length: 0.14 },
  error: { notes: [196], wave: 'square', length: 0.35 },
};

const GAP = 0.04;
const VOLUME = 0.15;

let audio: AudioContext | null = null;

export function playCue(cue: Cue): void {
  try {
    // Browsers only allow audio after a click or key press, which check-in always has.
    audio ??= new AudioContext();
    const context = audio;
    if (context.state === 'suspended') {
      void context.resume();
    }

    const { notes, wave, length } = TONES[cue];
    notes.forEach((frequency, index) => {
      const start = context.currentTime + index * (length + GAP);
      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = wave;
      oscillator.frequency.value = frequency;
      // Quick fade in and out, so the beep does not click.
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(VOLUME, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length);

      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + length + 0.02);
    });
  } catch {
    // No Web Audio (very old browser): the on-screen result is still there.
  }
}
