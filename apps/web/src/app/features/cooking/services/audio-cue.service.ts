import { Service } from '@angular/core';

/** Soft two-tone "ding-dong" (E5 -> A5); peak gain kept low so the chime never jars the kitchen. */
const CHIME_PEAK_GAIN = 0.16;
const CHIME_NOTE_SECONDS = 0.16;
const CHIME_SECOND_NOTE_OFFSET_SECONDS = 0.18;
const CHIME_ATTACK_SECONDS = 0.02;

/**
 * Synthesizes the Cooking Mode completion chime with the Web Audio API — zero external audio
 * assets. Browsers keep a fresh `AudioContext` suspended until a user gesture, so `unlock()`
 * must run synchronously inside taps such as `Start` or `Start Cooking` (MDN autoplay policy).
 */
@Service()
export class AudioCueService {
  #context: AudioContext | null = null;

  /** Creates (or resumes) the shared `AudioContext`; safe to call from any user-gesture handler. */
  unlock(): void {
    if (this.#context) {
      if (this.#context.state === 'suspended') void this.#context.resume();
      return;
    }

    if (typeof window === 'undefined' || typeof window.AudioContext !== 'function') return;
    try {
      this.#context = new window.AudioContext();
      if (this.#context.state === 'suspended') void this.#context.resume();
    } catch {
      this.#context = null;
    }
  }

  /**
   * Plays one short two-tone chime for a timer expiry. Silently no-ops until `unlock()` has run
   * and the context is actually running, so reload-recovery never replays a stale chime.
   */
  playChime(): void {
    const context = this.#context;
    if (context?.state !== 'running') return;

    const startAt = context.currentTime;
    this.#playTone(context, 659.25, startAt, 0.32);
    this.#playTone(context, 880.0, startAt + CHIME_SECOND_NOTE_OFFSET_SECONDS, 0.45);
  }

  #playTone(context: AudioContext, frequency: number, startAt: number, durationSeconds: number): void {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, startAt);

    // Ramp the gain from/to (near-)zero instead of switching at full amplitude: no clicks or pops.
    gain.gain.setValueAtTime(0, startAt);
    gain.gain.linearRampToValueAtTime(CHIME_PEAK_GAIN, startAt + CHIME_ATTACK_SECONDS);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSeconds);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + durationSeconds + CHIME_NOTE_SECONDS);
  }
}
