import { TestBed } from '@angular/core/testing';

import { LocalStorageService } from '@/core/storage';

import { COOKING_SESSION_STORAGE_KEY } from '../cooking-session.record';
import type { PersistedCookingSession } from '../cooking-session.types';
import { CookingSessionStorageService } from './cooking-session-storage.service';

function session(overrides: Partial<PersistedCookingSession> = {}): PersistedCookingSession {
  return {
    version: 1,
    activeRecipeId: '33333333-3333-4333-8333-333333333333',
    cookPortions: 2,
    currentStepIndex: 0,
    returnStepIndex: null,
    completedStepIds: [],
    autoCompletedStepIds: [],
    timers: {},
    isMuted: false,
    ...overrides,
  };
}

describe('CookingSessionStorageService', () => {
  function setup() {
    const storage = TestBed.inject(LocalStorageService);
    const service = TestBed.inject(CookingSessionStorageService);
    return { storage, service };
  }

  afterEach(() => {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should read null when no session is stored', () => {
    const { service } = setup();
    expect(service.read()).toBeNull();
  });

  it('should write and read back the single active session', () => {
    const { service } = setup();
    const stored = session({ currentStepIndex: 2, isMuted: true });

    service.write(stored);

    expect(service.read()).toEqual(stored);
    expect(window.localStorage.getItem(COOKING_SESSION_STORAGE_KEY)).not.toBeNull();
  });

  it('should clear the stored session', () => {
    const { service } = setup();
    service.write(session());

    service.clear();

    expect(service.read()).toBeNull();
  });

  it('should treat a corrupt stored record as no session', () => {
    const { storage, service } = setup();
    storage.setItem(COOKING_SESSION_STORAGE_KEY, '{"version":999}');

    expect(service.read()).toBeNull();
  });
});
