import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import type { UserProfile } from '@kajet/shared-contracts';
import { ZenToastService } from '@ui/toast';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, provideTestAppEnv, ThemeService } from '@/core';

import ProfileView from './profile';

describe('ProfileView', () => {
  const sampleUser: UserProfile = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'anna@kajet.local',
    displayName: 'Anna Kowalska',
    initials: 'AK',
    language: 'en',
    unitSystem: 'metric',
    appMode: 'simple',
    activeHouseholdId: '22222222-2222-4222-8222-222222222222',
    activeHousehold: {
      id: '22222222-2222-4222-8222-222222222222',
      name: "Anna Kowalska's Kitchen",
      role: 'owner',
    },
    dailyKcalGoal: 2000,
    dailyProteinGoal: 120,
    dailyCarbsGoal: 220,
    dailyFatGoal: 65,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };

  async function setup(overrides?: Partial<UserProfile>) {
    await TestBed.configureTestingModule({
      imports: [ProfileView],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideTestAppEnv()],
    }).compileComponents();

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const themeService = TestBed.inject(ThemeService);
    const transloco = TestBed.inject(TranslocoService);
    const toastService = TestBed.inject(ZenToastService);
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const hydratePromise = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush({ ...sampleUser, ...overrides });
    await hydratePromise;

    const fixture = TestBed.createComponent(ProfileView);
    await fixture.whenStable();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      authStore,
      httpTesting,
      themeService,
      transloco,
      toastService,
      navigateSpy,
    };
  }

  it('should hide daily macro goals in Simple Mode and reveal them in Macro Mode', async () => {
    const { fixture, el, httpTesting } = await setup({ appMode: 'simple' });

    expect(el.querySelector('[data-testid="profile-macro-goals-card"]')).toBeNull();
    expect(el.querySelector('[data-testid="profile-household-name"]')?.textContent).toContain(
      "Anna Kowalska's Kitchen"
    );
    expect(el.querySelector('[data-testid="profile-household-role"]')?.textContent).toContain('Owner');

    const modeSwitch = el.querySelector<HTMLButtonElement>(
      '[data-testid="profile-macro-mode-switch"] button[role="switch"]'
    );
    modeSwitch?.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne('/api/users/me');
    expect(req.request.body).toEqual({ appMode: 'macro' });
    req.flush({ ...sampleUser, appMode: 'macro' });
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="profile-macro-goals-card"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should preview derived initials live and persist edited profile details via PATCH /api/users/me', async () => {
    const { fixture, el, httpTesting, transloco, toastService } = await setup({ appMode: 'macro' });

    expect(el.querySelector('#profile-initials')).toBeNull();
    const avatar = el.querySelector<HTMLElement>('[data-testid="profile-avatar"]');
    expect(avatar?.textContent?.trim()).toBe('AK');

    const nameInput = el.querySelector<HTMLInputElement>('#profile-display-name');
    const langSelect = el.querySelector<HTMLSelectElement>('#profile-language');
    const unitSelect = el.querySelector<HTMLSelectElement>('#profile-unit-system');
    const kcalInput = el.querySelector<HTMLInputElement>('#profile-kcal-goal');
    const saveBtn = el.querySelector<HTMLButtonElement>('[data-testid="profile-save-button"]');
    if (!nameInput || !langSelect || !unitSelect || !kcalInput || !saveBtn) {
      throw new Error('Expected profile form controls');
    }

    nameInput.value = 'Maria Nowak';
    nameInput.dispatchEvent(new Event('input'));
    langSelect.value = 'pl';
    langSelect.dispatchEvent(new Event('change'));
    unitSelect.value = 'imperial';
    unitSelect.dispatchEvent(new Event('change'));
    kcalInput.value = '1850';
    kcalInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(avatar?.textContent?.trim()).toBe('MN');

    saveBtn.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne('/api/users/me');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      displayName: 'Maria Nowak',
      language: 'pl',
      unitSystem: 'imperial',
      dailyKcalGoal: 1850,
      dailyProteinGoal: 120,
      dailyCarbsGoal: 220,
      dailyFatGoal: 65,
    });
    req.flush({
      ...sampleUser,
      appMode: 'macro',
      displayName: 'Maria Nowak',
      initials: 'MN',
      language: 'pl',
      unitSystem: 'imperial',
      dailyKcalGoal: 1850,
    });
    await fixture.whenStable();

    expect(transloco.getActiveLang()).toBe('pl');
    expect(toastService.items().length).toBe(1);
    httpTesting.verify();
  });

  it('should reject non-integer dailyKcalGoal values', async () => {
    const { fixture, el, httpTesting } = await setup({ appMode: 'macro' });

    const kcalInput = el.querySelector<HTMLInputElement>('#profile-kcal-goal');
    const saveBtn = el.querySelector<HTMLButtonElement>('[data-testid="profile-save-button"]');
    if (!kcalInput || !saveBtn) {
      throw new Error('Expected kcal input and save button');
    }

    kcalInput.value = '1850.5';
    kcalInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(saveBtn.disabled).toBe(true);
    expect(el.querySelector('zen-hint[data-severity="error"]')?.textContent?.trim()).toBe('Enter a whole number');
    httpTesting.verify();
  });

  it('should switch theme and sign out from ProfileView', async () => {
    const { fixture, el, httpTesting, themeService, navigateSpy } = await setup();

    const darkBtn = el.querySelector<HTMLButtonElement>('[data-theme-option="dark"]');
    darkBtn?.click();
    await fixture.whenStable();
    expect(themeService.theme()).toBe('dark');

    const logoutBtn = el.querySelector<HTMLButtonElement>('[data-testid="profile-logout-button"]');
    logoutBtn?.click();
    await fixture.whenStable();

    httpTesting.expectOne('/api/auth/logout').flush({ message: 'Logged out' });
    expect(navigateSpy).toHaveBeenCalledWith(['/', 'login']);
    httpTesting.verify();
  });
});
