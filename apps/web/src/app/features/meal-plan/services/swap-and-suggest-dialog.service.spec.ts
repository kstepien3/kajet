import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ZenDialogService } from '@ui/dialog';

import { SwapAndSuggestDialog } from '../components/swap-and-suggest-dialog/swap-and-suggest-dialog';
import { SwapAndSuggestDialogService } from './swap-and-suggest-dialog.service';

describe('SwapAndSuggestDialogService', () => {
  const openSpy = vi.fn();

  function setup(): SwapAndSuggestDialogService {
    openSpy.mockClear();
    TestBed.configureTestingModule({
      providers: [{ provide: ZenDialogService, useValue: { open: openSpy } }],
    });
    return TestBed.inject(SwapAndSuggestDialogService);
  }

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should open slot mode with the localized slot header', () => {
    const service = setup();

    service.openSlotSuggestions('2026-12-14', 'lunch_dinner');

    expect(openSpy).toHaveBeenCalledWith(SwapAndSuggestDialog, {
      header: 'Suggestions for: Dinner',
      closeLabel: 'Close',
      size: 'md',
      inputs: { mode: 'slot', planDate: '2026-12-14', slot: 'lunch_dinner', entryId: null },
    });
  });

  it('should open swap mode with the replaced entry and its slot', () => {
    const service = setup();

    service.openSwap('2026-12-14', '22222222-2222-4222-8222-222222222222', 'supper');

    expect(openSpy).toHaveBeenCalledWith(SwapAndSuggestDialog, {
      header: 'Swap meal (Supper)',
      closeLabel: 'Close',
      size: 'md',
      inputs: {
        mode: 'swap',
        planDate: '2026-12-14',
        slot: 'supper',
        entryId: '22222222-2222-4222-8222-222222222222',
      },
    });
  });

  it('should open lighter mode without a slot', () => {
    const service = setup();

    service.openLighter('2026-12-14', '22222222-2222-4222-8222-222222222223');

    expect(openSpy).toHaveBeenCalledWith(SwapAndSuggestDialog, {
      header: 'Lighter option',
      closeLabel: 'Close',
      size: 'md',
      inputs: { mode: 'lighter', planDate: '2026-12-14', slot: null, entryId: '22222222-2222-4222-8222-222222222223' },
    });
  });
});
