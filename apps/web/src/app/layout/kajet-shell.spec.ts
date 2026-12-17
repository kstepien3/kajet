import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ZenToastService } from '@ui/toast';
import { firstValueFrom } from 'rxjs';

import { AuthStore, createMockUserProfile } from '@/core';
import { CookingSessionStore } from '@/features/cooking';
import { COOKING_SESSION_STORAGE_KEY, serializeCookingSession } from '@/features/cooking/cooking-session.record';
import { storedSession } from '@/features/cooking/testing/cooking-session.fixture';
import { createMockCookingRecipe } from '@/features/cooking/testing/mock-cooking-recipe';

import KajetShell from './kajet-shell';

describe('KajetShell', () => {
  const sampleUser = createMockUserProfile({
    email: 'maria@kajet.local',
    displayName: 'Maria Nowak',
    activeHousehold: {
      id: '22222222-2222-4222-8222-222222222222',
      role: 'owner',
    },
  });

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [KajetShell],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const toastService = TestBed.inject(ZenToastService);
    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(sampleUser);
    await hydratePromise;

    const mount = async (): Promise<ComponentFixture<KajetShell>> => {
      const fixture = TestBed.createComponent(KajetShell);
      await fixture.whenStable();
      return fixture;
    };
    const fixture = await mount();

    return { fixture, el: fixture.nativeElement as HTMLElement, authStore, httpTesting, toastService, mount };
  }

  afterEach(() => {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should hydrate the persisted cooking session when the shell boots', async () => {
    const recipe = createMockCookingRecipe();
    window.localStorage.setItem(COOKING_SESSION_STORAGE_KEY, serializeCookingSession(storedSession()));

    const { fixture, httpTesting } = await setup();
    const store = TestBed.inject(CookingSessionStore);

    const req = httpTesting.expectOne(`/api/recipes/${recipe.id}`);
    expect(req.request.method).toBe('GET');
    req.flush(recipe);
    await fixture.whenStable();

    expect(store.recipe()).toEqual(recipe);
    expect(store.hasActiveSession()).toBe(true);
    httpTesting.verify();
  });

  it('should not re-fetch the recipe when the shell remounts over a hydrated session', async () => {
    const recipe = createMockCookingRecipe();
    window.localStorage.setItem(COOKING_SESSION_STORAGE_KEY, serializeCookingSession(storedSession()));

    const { fixture, mount, httpTesting } = await setup();
    httpTesting.expectOne(`/api/recipes/${recipe.id}`).flush(recipe);
    await fixture.whenStable();

    // A remount (e.g. backing out of /cook/:id, where the shell never mounts and the view
    // launches the session itself) re-runs the shell trigger; the store's one-attempt guard
    // keeps it from queueing a second recipe fetch.
    const remounted = await mount();
    await remounted.whenStable();
    httpTesting.verify();

    expect(TestBed.inject(CookingSessionStore).hasActiveSession()).toBe(true);
  });

  it('should toggle Macro Mode via PATCH /api/users/me when shell switch is toggled', async () => {
    const { fixture, el, authStore, httpTesting } = await setup();

    const macroSwitch = el.querySelector<HTMLButtonElement>(
      '[data-testid="desktop-macro-mode-toggle"] button[role="switch"]'
    );
    macroSwitch?.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne('/api/users/me');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ appMode: 'macro' });
    req.flush({ ...sampleUser, appMode: 'macro' });
    await fixture.whenStable();

    expect(authStore.isMacroMode()).toBe(true);
    httpTesting.verify();
  });

  it('should open dynamic AddRecipeDialog when the sidebar Add Recipe button is clicked', async () => {
    const { fixture, el, httpTesting } = await setup();

    const addBtn = el.querySelector<HTMLButtonElement>('[data-testid="app-shell-add-recipe"]');
    addBtn?.click();
    await fixture.whenStable();

    const dialog = document.body.querySelector('dialog[zen-dialog]');
    expect(dialog).not.toBeNull();
    expect(dialog?.querySelector('[data-testid="add-recipe-dialog"]')).not.toBeNull();

    dialog?.querySelector<HTMLButtonElement>('.zen-dialog-close')?.click();
    await fixture.whenStable();
    expect(document.body.querySelector('dialog[zen-dialog]')).toBeNull();
    httpTesting.verify();
  });

  it('should show an error toast when toggling Macro Mode from the shell fails', async () => {
    const { fixture, el, authStore, httpTesting, toastService } = await setup();

    const macroSwitch = el.querySelector<HTMLButtonElement>(
      '[data-testid="desktop-macro-mode-toggle"] button[role="switch"]'
    );
    macroSwitch?.click();
    await fixture.whenStable();

    httpTesting
      .expectOne('/api/users/me')
      .flush({ message: 'Server error' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(authStore.isMacroMode()).toBe(false);
    expect(toastService.items().length).toBe(1);
    expect(toastService.items()[0]?.variant).toBe('danger');
    httpTesting.verify();
  });
});
