import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { UserProfile } from '@kajet/shared-contracts';
import { type ZenDialogOptions, type ZenDialogRef, ZenDialogService } from '@ui/dialog';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, createMockUserProfile } from '@/core';

import { SuggestDayDialog } from '../components/suggest-day-dialog/suggest-day-dialog';
import { SuggestDayDialogService } from './suggest-day-dialog.service';

describe('SuggestDayDialogService', () => {
  async function setup(profileOverrides: Partial<UserProfile> = {}) {
    const openSpy = vi.fn<(component: unknown, options: ZenDialogOptions) => ZenDialogRef<void>>();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ZenDialogService, useValue: { open: openSpy } },
      ],
    });

    const authStore = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const hydrated = firstValueFrom(authStore.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(createMockUserProfile(profileOverrides));
    await hydrated;

    return {
      service: TestBed.inject(SuggestDayDialogService),
      openSpy,
      openedOptions: () => openSpy.mock.calls[0]?.[1],
    };
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should open with the suggested-day header and the planDate input', async () => {
    const { service, openSpy } = await setup();

    service.open('2026-12-14');

    expect(openSpy).toHaveBeenCalledWith(SuggestDayDialog, {
      header: 'Suggested day',
      icon: expect.any(String),
      closeLabel: 'Close',
      size: 'md',
      inputs: { planDate: '2026-12-14' },
    });
  });

  it('should open without a dialog description even when a kcal goal is set', async () => {
    const { service, openedOptions } = await setup({ appMode: 'macro', dailyKcalGoal: 1850 });

    service.open('2026-12-14');

    expect(openedOptions()?.description).toBeUndefined();
  });
});
