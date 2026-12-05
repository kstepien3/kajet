import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';

import RegisterView from './register';

describe('RegisterView', () => {
  const registeredProfile = createMockUserProfile({
    email: 'jan@kajet.local',
    displayName: 'Jan Kowalski',
    language: 'pl',
    activeHousehold: {
      id: '22222222-2222-4222-8222-222222222222',
      name: "Jan Kowalski's Kitchen",
      role: 'owner',
    },
  });

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [RegisterView],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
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

    expect(el.querySelector('#register-initials')).toBeNull();
    const displayNameInput = el.querySelector<HTMLInputElement>('#register-display-name');
    const emailInput = el.querySelector<HTMLInputElement>('#register-email');
    const passwordInput = el.querySelector<HTMLInputElement>('#register-password');
    if (!submitBtn || !displayNameInput || !emailInput || !passwordInput) {
      throw new Error('Expected register form controls');
    }

    expect(displayNameInput.required).toBe(true);
    expect(displayNameInput.getAttribute('maxlength')).toBe('80');
    expect(emailInput.required).toBe(true);
    expect(emailInput.getAttribute('maxlength')).toBe('254');
    expect(passwordInput.required).toBe(true);
    expect(passwordInput.getAttribute('maxlength')).toBe('128');

    displayNameInput.value = 'Jan Kowalski';
    displayNameInput.dispatchEvent(new Event('input'));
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
    const emailInput = el.querySelector<HTMLInputElement>('#register-email');
    const passwordInput = el.querySelector<HTMLInputElement>('#register-password');
    if (!displayNameInput || !emailInput || !passwordInput) throw new Error('Expected register form controls');

    displayNameInput.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    emailInput.value = 'bad-email';
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = 'short';
    passwordInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const errorTexts = Array.from(el.querySelectorAll('zen-hint[data-severity="error"]')).map(hint =>
      hint.textContent?.trim()
    );
    expect(errorTexts).toEqual([
      'This field is required',
      'Enter a valid email address',
      'Must be at least 8 characters',
    ]);
    httpTesting.verify();
  });
});
