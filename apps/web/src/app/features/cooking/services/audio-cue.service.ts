import { DestroyRef, DOCUMENT, inject, Service } from '@angular/core';

/** Soft two-tone "ding-dong" (E5 -> A5); peak gain kept low so the chime never jars the kitchen. */
const CHIME_PEAK_GAIN = 0.16;
const CHIME_NOTE_SECONDS = 0.16;
const CHIME_SECOND_NOTE_OFFSET_SECONDS = 0.18;
const CHIME_ATTACK_SECONDS = 0.02;
const CHIME_CANCEL_FADE_SECONDS = 0.01;
const CHIME_CANCEL_STOP_SECONDS = 0.05;

/**
 * Synthesizes the Cooking Mode completion chime with the Web Audio API — zero external audio
 * assets. Browsers keep a fresh `AudioContext` suspended until a user gesture, so `unlock()`
 * must run synchronously inside taps such as `Start` or `Start Cooking` (MDN autoplay policy).
 */
@Service()
export class AudioCueService {
  readonly #document = inject(DOCUMENT);
  readonly #destroyRef = inject(DestroyRef);

  #context: AudioContext | null = null;
  /** Scheduled chime voices, so muting can fade out a chime that is already sounding. */
  readonly #voices = new Set<{ readonly oscillator: OscillatorNode; readonly gain: GainNode }>();

  constructor() {
    this.#document.addEventListener('visibilitychange', this.#handleVisibilityChange);
    this.#destroyRef.onDestroy(() =>
      this.#document.removeEventListener('visibilitychange', this.#handleVisibilityChange)
    );
  }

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
   * Plays one short two-tone chime for a timer expiry. Silently no-ops without a context; a
   * suspended one (e.g. right after returning from a hidden tab, or an iOS interruption) is
   * resumed first — but the tones are scheduled only once the resume is accepted, so a rejected
   * resume can never leave a stale chime queued to sound on some later unlock().
   */
  playChime(): void {
    const context = this.#context;
    if (!context || context.state === 'closed') return;

    if (context.state !== 'running') {
      context.resume().then(
        () => this.#scheduleChime(context),
        () => undefined
      );
      return;
    }

    this.#scheduleChime(context);
  }

  /** Fades out and stops any sounding chime so muting takes effect immediately. */
  cancelChime(): void {
    const context = this.#context;
    if (!context || this.#voices.size === 0) return;

    const now = context.currentTime;
    for (const voice of this.#voices) {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setTargetAtTime(0, now, CHIME_CANCEL_FADE_SECONDS);
      voice.oscillator.stop(now + CHIME_CANCEL_STOP_SECONDS);
    }
    this.#voices.clear();
  }

  // iOS can interrupt (and browsers can suspend) the context while the tab is hidden; resuming
  // on return keeps the next live expiry chime-ready without waiting for the next tap.
  #handleVisibilityChange = (): void => {
    const context = this.#context;
    if (!context || this.#document.visibilityState !== 'visible') return;

    const state = context.state;
    if (state === 'running' || state === 'closed') return;
    void context.resume().catch(() => undefined);
  };

  #scheduleChime(context: AudioContext): void {
    if (context.state === 'closed') return;

    const startAt = context.currentTime;
    this.#playTone(context, 659.25, startAt, 0.32);
    this.#playTone(context, 880.0, startAt + CHIME_SECOND_NOTE_OFFSET_SECONDS, 0.45);
  }

  #playTone(context: AudioContext, frequency: number, startAt: number, durationSeconds: number): void {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const voice = { oscillator, gain };
    this.#voices.add(voice);
    oscillator.onended = (): void => {
      this.#voices.delete(voice);
    };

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
