import { TestBed } from '@angular/core/testing';

import { AudioCueService } from './audio-cue.service';

interface FakeAudioParamStub {
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  cancelScheduledValues: ReturnType<typeof vi.fn>;
  setTargetAtTime: ReturnType<typeof vi.fn>;
}

interface FakeOscillatorStub {
  type: string;
  frequency: FakeAudioParamStub;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface FakeGainStub {
  gain: FakeAudioParamStub;
  connect: ReturnType<typeof vi.fn>;
}

class FakeAudioContextStub {
  state = 'suspended';
  currentTime = 2.5;
  destination = { kind: 'destination' };
  readonly oscillators: FakeOscillatorStub[] = [];
  readonly gains: FakeGainStub[] = [];
  readonly resume = vi.fn(() => {
    this.state = 'running';
    return Promise.resolve();
  });

  createOscillator(): FakeOscillatorStub {
    const oscillator: FakeOscillatorStub = {
      type: 'sine',
      frequency: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        cancelScheduledValues: vi.fn(),
        setTargetAtTime: vi.fn(),
      },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    this.oscillators.push(oscillator);
    return oscillator;
  }

  createGain(): FakeGainStub {
    const gain: FakeGainStub = {
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        cancelScheduledValues: vi.fn(),
        setTargetAtTime: vi.fn(),
      },
      connect: vi.fn(),
    };
    this.gains.push(gain);
    return gain;
  }
}

describe('AudioCueService', () => {
  let service: AudioCueService;
  let context: FakeAudioContextStub;

  function installAudioContext(): FakeAudioContextStub {
    const stub = new FakeAudioContextStub();
    Object.defineProperty(window, 'AudioContext', {
      value: function AudioContext() {
        return stub;
      },
      configurable: true,
    });
    return stub;
  }

  function setup(): AudioCueService {
    service = TestBed.inject(AudioCueService);
    return service;
  }

  afterEach(() => {
    Reflect.deleteProperty(window, 'AudioContext');
    vi.useRealTimers();
  });

  it('should be a no-op when the browser exposes no AudioContext', () => {
    setup();
    expect(() => service.unlock()).not.toThrow();
    expect(() => service.playChime()).not.toThrow();
  });

  it('should create and resume the AudioContext synchronously on unlock', () => {
    context = installAudioContext();
    setup();

    service.unlock();

    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(context.state).toBe('running');
  });

  it('should create the AudioContext only once across repeated unlocks', () => {
    context = installAudioContext();
    setup();

    service.unlock();
    service.unlock();
    service.unlock();

    expect(context.resume).toHaveBeenCalledTimes(1);
  });

  it('should play a single two-tone chime with click-free gain envelopes after unlock', () => {
    context = installAudioContext();
    setup();
    service.unlock();

    service.playChime();

    expect(context.oscillators).toHaveLength(2);
    expect(context.gains).toHaveLength(2);

    for (const gain of context.gains) {
      // Envelope starts at zero and ramps: no abrupt start/stop at non-zero amplitude (clicks/pops).
      expect(gain.gain.setValueAtTime).toHaveBeenCalledWith(0, expect.any(Number));
      expect(gain.gain.linearRampToValueAtTime).toHaveBeenCalledWith(expect.any(Number), expect.any(Number));
      expect(gain.gain.exponentialRampToValueAtTime).toHaveBeenCalledWith(expect.any(Number), expect.any(Number));
    }
    for (const oscillator of context.oscillators) {
      expect(oscillator.start).toHaveBeenCalledWith(expect.any(Number));
      expect(oscillator.stop).toHaveBeenCalledWith(expect.any(Number));
      expect(oscillator.connect).toHaveBeenCalled();
    }
  });

  it('should be silent when no AudioContext exists yet', () => {
    context = installAudioContext();
    setup();
    // Never unlocked: the context does not exist yet, so expiry chimes must not throw or play.
    service.playChime();
    expect(context.oscillators).toHaveLength(0);
  });

  it('should resume a suspended context and schedule the expiry chime once it runs', async () => {
    context = installAudioContext();
    setup();
    service.unlock();
    context.state = 'suspended';
    const resumesBefore = context.resume.mock.calls.length;

    // A live expiry reaching a suspended context (OS suspension, iOS interruption) resumes it
    // instead of dying silently; the tones are scheduled only after the resume is accepted.
    service.playChime();

    expect(context.resume).toHaveBeenCalledTimes(resumesBefore + 1);
    await vi.waitFor(() => {
      expect(context.oscillators).toHaveLength(2);
    });
  });

  it('should not schedule the expiry chime when the context refuses to resume', async () => {
    context = installAudioContext();
    setup();
    service.unlock();
    context.state = 'suspended';
    context.resume.mockImplementation(() => Promise.reject(new Error('no user gesture')));

    // A rejected resume must not leave tones queued at stale timestamps — they would sound as a
    // late chime on the next unlock(), against the "never a stale chime" rule.
    service.playChime();
    await vi.waitFor(() => {
      expect(context.resume).toHaveBeenCalledTimes(2);
    });

    expect(context.oscillators).toHaveLength(0);
  });

  it('should resume a context suspended by the OS when the tab becomes visible again', () => {
    context = installAudioContext();
    setup();
    service.unlock();
    context.state = 'suspended';
    const resumesBefore = context.resume.mock.calls.length;

    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(context.resume).toHaveBeenCalledTimes(resumesBefore);

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(context.resume).toHaveBeenCalledTimes(resumesBefore + 1);
  });

  it('should fade out and stop a sounding chime when cancelChime runs', () => {
    context = installAudioContext();
    setup();
    service.unlock();
    service.playChime();

    service.cancelChime();

    for (const gain of context.gains) {
      expect(gain.gain.cancelScheduledValues).toHaveBeenCalledWith(context.currentTime);
      expect(gain.gain.setTargetAtTime).toHaveBeenCalledWith(0, context.currentTime, expect.any(Number));
    }
    for (const oscillator of context.oscillators) {
      expect(oscillator.stop).toHaveBeenCalledWith(context.currentTime + 0.05);
    }
  });
});
