import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import type { UserProfile } from '@kajet/shared-contracts';
import { ZenToastService } from '@ui/toast';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile, ThemeService } from '@/core';

import ProfileView from './profile';

describe('ProfileView', () => {
  const sampleUser = createMockUserProfile({
    dailyKcalGoal: 2000,
    dailyProteinGoal: 120,
    dailyCarbsGoal: 220,
    dailyFatGoal: 65,
  });

  async function setup(overrides?: Partial<UserProfile>) {
    await TestBed.configureTestingModule({
      imports: [ProfileView],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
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
    flushSavedProductsFetches(httpTesting);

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

  /**
   * Macro Mode mounts the saved Quick Products section, which fetches personal
   * Products; answer that request so `httpTesting.verify()` stays clean.
   */
  function flushSavedProductsFetches(httpTesting: HttpTestingController): void {
    for (const req of httpTesting.match(r => r.method === 'GET' && r.url === '/api/products')) {
      req.flush([]);
    }
  }

  it('should hide daily macro goals in Simple Mode and reveal them in Macro Mode', async () => {
    const { fixture, el, httpTesting } = await setup({ appMode: 'simple' });

    expect(el.querySelector('[data-testid="profile-macro-goals-card"]')).toBeNull();
    expect(el.querySelector('[data-testid="profile-household-name"]')?.textContent).toContain('Household');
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
    flushSavedProductsFetches(httpTesting);

    expect(el.querySelector('[data-testid="profile-macro-goals-card"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should preview derived initials live and persist edited profile details via PATCH /api/users/me', async () => {
    const { fixture, el, httpTesting, transloco, toastService } = await setup({ appMode: 'macro' });

    expect(el.querySelector('#profile-initials')).toBeNull();
    const avatar = el.querySelector<HTMLElement>('[data-testid="profile-avatar"]');
    expect(avatar?.textContent?.trim()).toBe('TB');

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
    if (!kcalInput || !saveBtn) throw new Error('Expected kcal input and save button');

    kcalInput.value = '1850.5';
    kcalInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(saveBtn.disabled).toBe(true);
    expect(el.querySelector('zen-hint[data-severity="error"]')?.textContent?.trim()).toBe('Enter a whole number');
    httpTesting.verify();
  });

  it('should include min and max bounds in translated validation errors for macro goals', async () => {
    const { fixture, el, httpTesting } = await setup({ appMode: 'macro' });

    const kcalInput = el.querySelector<HTMLInputElement>('#profile-kcal-goal');
    if (!kcalInput) throw new Error('Expected kcal input');

    kcalInput.value = '-1';
    kcalInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.querySelector('zen-hint[data-severity="error"]')?.textContent?.trim()).toBe('Value must be at least 0');

    kcalInput.value = '25000';
    kcalInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el.querySelector('zen-hint[data-severity="error"]')?.textContent?.trim()).toBe(
      'Value must be at most 20000'
    );
    httpTesting.verify();
  });

  it('should expose novalidate and native validation attributes when the form renders', async () => {
    const { el } = await setup({ appMode: 'macro' });

    const profileForm = el.querySelector('form.profile-form');
    expect(profileForm?.hasAttribute('novalidate')).toBe(true);

    const displayNameInput = el.querySelector<HTMLInputElement>('#profile-display-name');
    expect(displayNameInput?.required).toBe(true);
    expect(displayNameInput?.getAttribute('maxlength')).toBe('80');

    const languageSelect = el.querySelector<HTMLSelectElement>('#profile-language');
    expect(languageSelect?.required).toBe(true);

    const unitSelect = el.querySelector<HTMLSelectElement>('#profile-unit-system');
    expect(unitSelect?.required).toBe(true);

    const kcalInput = el.querySelector<HTMLInputElement>('#profile-kcal-goal');
    expect(kcalInput?.required).toBe(false);
    expect(kcalInput?.getAttribute('min')).toBe('0');
    expect(kcalInput?.getAttribute('max')).toBe('20000');

    const proteinInput = el.querySelector<HTMLInputElement>('#profile-protein-goal');
    expect(proteinInput?.getAttribute('min')).toBe('0');
    expect(proteinInput?.getAttribute('max')).toBe('2000');
  });

  it('should re-render translated validation errors when the language changes', async () => {
    const { fixture, el, transloco, httpTesting } = await setup({ appMode: 'macro' });

    const kcalInput = el.querySelector<HTMLInputElement>('#profile-kcal-goal');
    if (!kcalInput) throw new Error('Expected kcal input');

    kcalInput.value = '25000';
    kcalInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(el.querySelector('zen-hint[data-severity="error"]')?.textContent?.trim()).toBe(
      'Value must be at most 20000'
    );

    transloco.setActiveLang('pl');
    await fixture.whenStable();

    expect(el.querySelector('zen-hint[data-severity="error"]')?.textContent?.trim()).toBe(
      'Wartość może wynosić maksymalnie 20000'
    );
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

  it('should allow saving Simple Mode fields when hidden macro goals have invalid values', async () => {
    const { fixture, el, httpTesting } = await setup({ appMode: 'macro' });

    const kcalInput = el.querySelector<HTMLInputElement>('#profile-kcal-goal');
    const nameInput = el.querySelector<HTMLInputElement>('#profile-display-name');
    const saveBtn = el.querySelector<HTMLButtonElement>('[data-testid="profile-save-button"]');
    const modeSwitch = el.querySelector<HTMLButtonElement>(
      '[data-testid="profile-macro-mode-switch"] button[role="switch"]'
    );
    if (!kcalInput || !nameInput || !saveBtn || !modeSwitch) throw new Error('Expected profile controls');

    kcalInput.value = '-1';
    kcalInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(saveBtn.disabled).toBe(true);

    modeSwitch.click();
    await fixture.whenStable();
    httpTesting.expectOne('/api/users/me').flush({ ...sampleUser, appMode: 'simple' });
    await fixture.whenStable();

    nameInput.value = 'Maria Nowak';
    nameInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(saveBtn.disabled).toBe(false);
    saveBtn.click();
    await fixture.whenStable();

    const saveReq = httpTesting.expectOne('/api/users/me');
    expect(saveReq.request.body).toEqual({
      displayName: 'Maria Nowak',
      language: 'en',
      unitSystem: 'metric',
    });
    saveReq.flush({ ...sampleUser, appMode: 'simple', displayName: 'Maria Nowak' });
    httpTesting.verify();
  });

  it('should show an error toast when toggling Macro Mode fails', async () => {
    const { fixture, el, httpTesting, toastService } = await setup({ appMode: 'simple' });

    const modeSwitch = el.querySelector<HTMLButtonElement>(
      '[data-testid="profile-macro-mode-switch"] button[role="switch"]'
    );
    modeSwitch?.click();
    await fixture.whenStable();

    httpTesting
      .expectOne('/api/users/me')
      .flush({ message: 'Update failed' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(toastService.items().length).toBe(1);
    expect(toastService.items()[0]?.variant).toBe('danger');
    httpTesting.verify();
  });
});
