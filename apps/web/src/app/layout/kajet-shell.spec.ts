import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { UserProfile } from '@kajet/shared-contracts';
import { firstValueFrom } from 'rxjs';

import { AuthStore, provideTestAppEnv } from '@/core';

import KajetShell from './kajet-shell';

describe('KajetShell', () => {
  const sampleUser: UserProfile = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'maria@kajet.local',
    displayName: 'Maria Nowak',
    initials: 'MN',
    language: 'en',
    unitSystem: 'metric',
    appMode: 'simple',
    activeHouseholdId: '22222222-2222-4222-8222-222222222222',
    activeHousehold: {
      id: '22222222-2222-4222-8222-222222222222',
      name: "Maria Nowak's Kitchen",
      role: 'owner',
    },
    dailyKcalGoal: null,
    dailyProteinGoal: null,
    dailyCarbsGoal: null,
    dailyFatGoal: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [KajetShell],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideTestAppEnv()],
    }).compileComponents();

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(sampleUser);
    await hydratePromise;

    const fixture = TestBed.createComponent(KajetShell);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, authStore, httpTesting };
  }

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
});
