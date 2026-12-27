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
  const openSpy = vi.fn<(component: unknown, options: ZenDialogOptions) => ZenDialogRef<void>>();

  async function setup(profileOverrides: Partial<UserProfile> = {}): Promise<SuggestDayDialogService> {
    openSpy.mockClear();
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

    return TestBed.inject(SuggestDayDialogService);
  }

  function openedOptions(): ZenDialogOptions | undefined {
    return openSpy.mock.calls[0]?.[1];
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should open with the suggested-day header and the planDate input', async () => {
    const service = await setup();

    service.open('2026-12-14');

    expect(openSpy).toHaveBeenCalledWith(SuggestDayDialog, {
      header: 'Suggested day',
      icon: expect.any(String),
      closeLabel: 'Close',
      size: 'md',
      inputs: { planDate: '2026-12-14' },
    });
  });

  it('should add the kcal-goal subtitle only in Macro Mode when a goal is set', async () => {
    const service = await setup({ appMode: 'macro', dailyKcalGoal: 1850 });

    service.open('2026-12-14');

    expect(openedOptions()?.description).toBe('Matched to your goal (1,850 kcal)');
  });

  it('should omit the subtitle in Macro Mode without a kcal goal', async () => {
    const service = await setup({ appMode: 'macro' });

    service.open('2026-12-14');

    expect(openedOptions()?.description).toBeUndefined();
  });

  it('should omit the subtitle in Simple Mode even when a kcal goal is set', async () => {
    const service = await setup({ appMode: 'simple', dailyKcalGoal: 1850 });

    service.open('2026-12-14');

    expect(openedOptions()?.description).toBeUndefined();
  });
});
