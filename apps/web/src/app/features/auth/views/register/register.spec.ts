import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import type { UserProfile } from '@kajet/shared-contracts';
import { vi } from 'vitest';

import { AuthStore, provideTestAppEnv } from '@/core';

import RegisterView from './register';

describe('RegisterView', () => {
  const registeredProfile: UserProfile = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'jan@kajet.local',
    displayName: 'Jan Kowalski',
    initials: 'JK',
    language: 'pl',
    unitSystem: 'metric',
    appMode: 'simple',
    activeHouseholdId: '22222222-2222-4222-8222-222222222222',
    activeHousehold: {
      id: '22222222-2222-4222-8222-222222222222',
      name: "Jan Kowalski's Kitchen",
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
      imports: [RegisterView],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestAppEnv(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({}),
            },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(RegisterView);
    const httpTesting = TestBed.inject(HttpTestingController);
    const authStore = TestBed.inject(AuthStore);
    const router = TestBed.inject(Router);
    const navigateByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    await fixture.whenStable();

    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      httpTesting,
      authStore,
      navigateByUrlSpy,
    };
  }

  it('should validate required fields and register a new Member in Simple Mode', async () => {
    const { fixture, el, httpTesting, authStore, navigateByUrlSpy } = await setup();

    const submitBtn = el.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(submitBtn?.disabled).toBe(true);

    const displayNameInput = el.querySelector<HTMLInputElement>('#register-display-name');
    const initialsInput = el.querySelector<HTMLInputElement>('#register-initials');
    const emailInput = el.querySelector<HTMLInputElement>('#register-email');
    const passwordInput = el.querySelector<HTMLInputElement>('#register-password');
    if (!submitBtn || !displayNameInput || !initialsInput || !emailInput || !passwordInput) {
      throw new Error('Expected register form controls');
    }

    displayNameInput.value = 'Jan Kowalski';
    displayNameInput.dispatchEvent(new Event('input'));
    initialsInput.value = 'JK';
    initialsInput.dispatchEvent(new Event('input'));
    emailInput.value = 'jan@kajet.local';
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = 'Password123!';
    passwordInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(submitBtn.disabled).toBe(false);
    submitBtn.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne('/api/auth/register');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      displayName: 'Jan Kowalski',
      initials: 'JK',
      email: 'jan@kajet.local',
      password: 'Password123!',
      language: 'en',
      unitSystem: 'metric',
    });
    req.flush({ user: registeredProfile, accessToken: 'jwt-token' });
    await fixture.whenStable();

    expect(authStore.isAuthenticated()).toBe(true);
    expect(authStore.appMode()).toBe('simple');
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/');
    httpTesting.verify();
  });

  it('should display translated Signal Forms validation errors when controls are invalid', async () => {
    const { fixture, el, httpTesting } = await setup();

    const displayNameInput = el.querySelector<HTMLInputElement>('#register-display-name');
    const initialsInput = el.querySelector<HTMLInputElement>('#register-initials');
    const emailInput = el.querySelector<HTMLInputElement>('#register-email');
    const passwordInput = el.querySelector<HTMLInputElement>('#register-password');
    if (!displayNameInput || !initialsInput || !emailInput || !passwordInput) {
      throw new Error('Expected register form controls');
    }

    displayNameInput.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    initialsInput.value = 'ABCDE';
    initialsInput.dispatchEvent(new Event('input'));
    emailInput.value = 'bad-email';
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = 'short';
    passwordInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const errorTexts = Array.from(el.querySelectorAll('zen-hint[data-severity="error"]')).map(hint =>
      hint.textContent?.trim()
    );
    expect(errorTexts).toEqual([
      'Display name is required',
      'Initials can be at most 4 characters',
      'Enter a valid email address',
      'Password must be at least 8 characters',
    ]);
    httpTesting.verify();
  });
});
