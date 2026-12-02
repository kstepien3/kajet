import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import type { UserProfile } from '@kajet/shared-contracts';
import { vi } from 'vitest';

import { AuthStore, provideTestAppEnv } from '@/core';

import LoginView from './login';

describe('LoginView', () => {
  const sampleProfile: UserProfile = {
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
    dailyKcalGoal: null,
    dailyProteinGoal: null,
    dailyCarbsGoal: null,
    dailyFatGoal: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };

  async function setup(returnUrl?: string) {
    await TestBed.configureTestingModule({
      imports: [LoginView],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTestAppEnv(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}),
            },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(LoginView);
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

  it('should submit credentials, authenticate Member, and redirect to returnUrl', async () => {
    const { fixture, el, httpTesting, authStore, navigateByUrlSpy } = await setup('/shopping-list');

    const submitBtn = el.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(submitBtn?.disabled).toBe(true);

    const emailInput = el.querySelector<HTMLInputElement>('input[type="email"]');
    const passwordInput = el.querySelector<HTMLInputElement>('input[type="password"]');
    if (!emailInput || !passwordInput || !submitBtn) {
      throw new Error('Expected login form controls');
    }
    emailInput.value = 'anna@kajet.local';
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = 'Password123!';
    passwordInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(submitBtn.disabled).toBe(false);
    submitBtn.click();
    await fixture.whenStable();

    const req = httpTesting.expectOne('/api/auth/login');
    expect(req.request.body).toEqual({
      email: 'anna@kajet.local',
      password: 'Password123!',
    });
    req.flush({ user: sampleProfile, accessToken: 'jwt-token' });
    await fixture.whenStable();

    expect(authStore.isAuthenticated()).toBe(true);
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/shopping-list');
    httpTesting.verify();
  });

  it('should render an error alert when sign-in fails with 401', async () => {
    const { fixture, el, httpTesting } = await setup();

    const emailInput = el.querySelector<HTMLInputElement>('input[type="email"]');
    const passwordInput = el.querySelector<HTMLInputElement>('input[type="password"]');
    const submitBtn = el.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!emailInput || !passwordInput || !submitBtn) {
      throw new Error('Expected login form controls');
    }
    emailInput.value = 'anna@kajet.local';
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = 'wrongpass';
    passwordInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    submitBtn.click();
    await fixture.whenStable();

    httpTesting
      .expectOne('/api/auth/login')
      .flush({ message: 'Invalid email or password' }, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();

    const alert = el.querySelector('zen-alert[data-variant="danger"]');
    expect(alert?.textContent).toContain('Invalid email or password');
    httpTesting.verify();
  });

  it('should display translated Signal Forms validation errors when touched or invalid', async () => {
    const { fixture, el, httpTesting } = await setup();

    const emailInput = el.querySelector<HTMLInputElement>('#login-email');
    const passwordInput = el.querySelector<HTMLInputElement>('#login-password');
    if (!emailInput || !passwordInput) {
      throw new Error('Expected login form controls');
    }

    emailInput.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    passwordInput.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await fixture.whenStable();

    const requiredErrors = Array.from(el.querySelectorAll('zen-hint[data-severity="error"]')).map(hint =>
      hint.textContent?.trim()
    );
    expect(requiredErrors).toEqual(['Email is required', 'Password is required']);

    emailInput.value = 'not-an-email';
    emailInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const invalidEmailErrors = Array.from(el.querySelectorAll('zen-hint[data-severity="error"]')).map(hint =>
      hint.textContent?.trim()
    );
    expect(invalidEmailErrors).toContain('Enter a valid email address');
    httpTesting.verify();
  });
});
