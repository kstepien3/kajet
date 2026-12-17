import { TestBed } from '@angular/core/testing';
import type { Mock } from 'vitest';

import { WakeLockService } from './wake-lock.service';

interface SentinelStub {
  released: boolean;
  release: Mock<() => Promise<void>>;
  addEventListener: Mock<(type: string, listener: EventListener) => void>;
  removeEventListener: Mock<(type: string, listener: EventListener) => void>;
  fireSystemRelease: () => void;
}

function createSentinelStub(): SentinelStub {
  const releaseListeners: EventListener[] = [];
  const stub: SentinelStub = {
    released: false,
    release: vi.fn(() => {
      stub.released = true;
      stub.fireSystemRelease();
      return Promise.resolve();
    }),
    addEventListener: vi.fn((type: string, listener: EventListener) => {
      if (type === 'release') releaseListeners.push(listener);
    }),
    removeEventListener: vi.fn(),
    fireSystemRelease: () => {
      stub.released = true;
      for (const listener of releaseListeners) listener(new Event('release'));
    },
  };
  return stub;
}

function installWakeLock(request: Mock<() => Promise<SentinelStub>>): void {
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
}

function setVisibilityState(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
}

describe('WakeLockService', () => {
  let service: WakeLockService;

  function setup(): WakeLockService {
    service = TestBed.inject(WakeLockService);
    return service;
  }

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'wakeLock');
    setVisibilityState('visible');
  });

  it('should no-op silently when the browser does not support Wake Lock', async () => {
    setup();
    await service.request();
    expect(service.isActive()).toBe(false);
  });

  it('should acquire the screen wake lock on request and release it on release', async () => {
    const sentinel = createSentinelStub();
    const request = vi.fn(() => Promise.resolve(sentinel));
    installWakeLock(request);
    setup();

    await service.request();

    expect(request).toHaveBeenCalledWith('screen');
    expect(service.isActive()).toBe(true);

    service.release();
    expect(sentinel.release).toHaveBeenCalledTimes(1);
    expect(service.isActive()).toBe(false);
  });

  it('should release a sentinel that arrives after release() already landed', async () => {
    let resolveRequest: ((sentinel: SentinelStub) => void) | undefined;
    const request = vi.fn(
      () =>
        new Promise<SentinelStub>(resolve => {
          resolveRequest = resolve;
        })
    );
    installWakeLock(request);
    setup();

    const pending = service.request();
    // The user leaves Cooking Mode while the browser is still granting the lock.
    service.release();

    const lateSentinel = createSentinelStub();
    resolveRequest?.(lateSentinel);
    await pending;

    // The late-arriving lock must not leak: it is released instead of adopted.
    expect(lateSentinel.release).toHaveBeenCalledTimes(1);
    expect(service.isActive()).toBe(false);
  });

  it('should stay inactive when the browser rejects the request (battery saver, denial)', async () => {
    installWakeLock(vi.fn(() => Promise.reject(new Error('NotAllowedError'))));
    setup();

    await expect(service.request()).resolves.toBeUndefined();
    expect(service.isActive()).toBe(false);
  });

  it('should re-acquire on visibilitychange after a system release, but only while wanted', async () => {
    const firstSentinel = createSentinelStub();
    let calls = 0;
    const request = vi.fn(() => {
      calls += 1;
      return Promise.resolve(calls === 1 ? firstSentinel : createSentinelStub());
    });
    installWakeLock(request);
    setVisibilityState('hidden');
    setup();

    await service.request();
    expect(service.isActive()).toBe(true);

    // The system drops the lock while the tab is hidden; no re-acquisition until visible again.
    firstSentinel.fireSystemRelease();
    expect(service.isActive()).toBe(false);

    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(service.isActive()).toBe(false);

    setVisibilityState('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(service.isActive()).toBe(true);
    expect(request).toHaveBeenCalledTimes(2);

    service.release();
    setVisibilityState('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    setVisibilityState('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(request).toHaveBeenCalledTimes(2);
    expect(service.isActive()).toBe(false);
  });

  it('should reflect a sentinel released through its own release() in isActive', async () => {
    const sentinel = createSentinelStub();
    installWakeLock(vi.fn(() => Promise.resolve(sentinel)));
    setup();

    await service.request();
    expect(service.isActive()).toBe(true);

    sentinel.release();
    await Promise.resolve();
    expect(service.isActive()).toBe(false);
  });
});
