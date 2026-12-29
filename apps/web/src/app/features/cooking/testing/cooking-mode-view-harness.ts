import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { type Provider, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { type MockInstance, vi } from 'vitest';

import type { RecipeResponse } from '@kajet/shared-contracts';

import { COOKING_SESSION_STORAGE_KEY, serializeCookingSession } from '../cooking-session.record';
import type { PersistedCookingSession, StepTimerState } from '../cooking-session.types';
import { CookingSessionStore } from '../store/cooking-session.store';
import CookingModeView from '../views/cooking-mode/cooking-mode';
import { createMockCookingRecipe } from './mock-cooking-recipe';

export { storedSession } from './cooking-session.fixture';

export interface CookingModeViewSetupOptions {
  /** Recipe served by the mocked GET; defaults to the shared cooking fixture. */
  recipe?: RecipeResponse;
  /** Router navigation state (`history.state`) resolved into launch inputs. */
  state?: unknown;
  /** Expect the recipe request but never flush it. */
  skipFlush?: boolean;
  /** Expect no recipe request at all. */
  noRequest?: boolean;
  /** Skip `fixture.whenStable()` — fake-timer tests settle with `advanceTimersByTimeAsync` instead. */
  skipStable?: boolean;
  /** Persisted session seeded into localStorage before the view launches. */
  stored?: PersistedCookingSession;
  /** Flush the recipe request as an HTTP error instead of success. */
  error?: { status: number; statusText: string };
  /** Extra providers layered over the defaults (e.g. a stubbed NavigationHistoryService). */
  providers?: Provider[];
}

/** Everything a Cooking Mode view spec needs from a mounted fixture. */
export interface CookingModeViewHarness {
  readonly fixture: ComponentFixture<CookingModeView>;
  readonly el: HTMLElement;
  readonly httpTesting: HttpTestingController;
  readonly request: TestRequest | null;
  readonly router: Router;
  readonly store: InstanceType<typeof CookingSessionStore>;
  readonly navigateByUrlSpy: MockInstance<Router['navigateByUrl']>;
}

/**
 * TestBed harness for Cooking Mode view specs: clears the persisted session, seeds optional
 * router state and stored sessions, mounts the view, and flushes (or skips) the recipe request.
 */
export async function setupCookingModeView(options: CookingModeViewSetupOptions = {}): Promise<CookingModeViewHarness> {
  window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  if (options.stored) {
    window.localStorage.setItem(COOKING_SESSION_STORAGE_KEY, serializeCookingSession(options.stored));
  }
  history.replaceState(options.state ?? null, '');
  const currentRecipe = options.recipe ?? createMockCookingRecipe();
  const paramMap$ = new BehaviorSubject(convertToParamMap({ id: currentRecipe.id }));

  await TestBed.configureTestingModule({
    imports: [CookingModeView],
    providers: [
      provideZonelessChangeDetection(),
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      ...(options.providers ?? []),
      { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable() } },
    ],
  }).compileComponents();

  const httpTesting = TestBed.inject(HttpTestingController);
  const router = TestBed.inject(Router);
  const store = TestBed.inject(CookingSessionStore);
  const navigateByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

  const fixture = TestBed.createComponent(CookingModeView);
  const el = rootElementOf(fixture);
  const request = options.noRequest ? null : httpTesting.expectOne(`/api/recipes/${currentRecipe.id}`);
  if (request && !options.skipFlush) {
    if (options.error) {
      request.flush({ message: options.error.statusText }, options.error);
    } else {
      request.flush(currentRecipe);
    }
  }
  // `whenStable` waits on real timers, so fake-timer tests pass `skipStable` and settle with
  // `await vi.advanceTimersByTimeAsync(0)` plus an explicit `detectChanges()` before DOM asserts.
  if (!options.skipStable) await fixture.whenStable();

  return { fixture, el, httpTesting, request, router, store, navigateByUrlSpy };
}

/** Types the fixture's `any`-typed root element without an `as` assertion (production rule). */
function rootElementOf(fixture: { nativeElement: unknown }): HTMLElement {
  const node = fixture.nativeElement;
  if (!(node instanceof HTMLElement)) {
    throw new TypeError('Cooking Mode fixture root is not an HTMLElement');
  }
  return node;
}

/** Running timer fixture anchored at `targetEndTimestampMs`. */
export function runningTimer(stepId: string, targetEndTimestampMs: number): StepTimerState {
  return {
    stepId,
    totalSeconds: 360,
    remainingSeconds: 300,
    targetEndTimestampMs,
    isRunning: true,
    isFinished: false,
    isAcknowledged: false,
  };
}

export function click(el: HTMLElement, testId: string): void {
  el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)?.click();
}

export function text(el: HTMLElement, testId: string): string {
  return el.querySelector(`[data-testid="${testId}"]`)?.textContent?.trim() ?? '';
}

/** Dialogs attach to `document.body`, outside the component fixture. */
export function bodyDialogButton(testId: string): HTMLButtonElement | null {
  return document.body.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
}

/** The open body-attached ZenDialog element (outside the component fixture), if any. */
export function bodyDialog(): HTMLDialogElement | null {
  return document.body.querySelector('dialog[zen-dialog]');
}

/** Closes the open body-attached dialog through its header close button; specs never leak one. */
export function closeBodyDialog(): void {
  document.body.querySelector<HTMLButtonElement>('.zen-dialog-close')?.click();
}

/** Per-test cleanup for Cooking Mode view specs: real timers, no wake-lock stub, empty storage. */
export function cleanupCookingModeTestState(): void {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'wakeLock');
  window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
}
