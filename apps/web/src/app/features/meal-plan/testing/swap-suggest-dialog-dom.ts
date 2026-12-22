import type { HttpTestingController } from '@angular/common/http/testing';
import type { ComponentFixture } from '@angular/core/testing';

import type { SwapAndSuggestDialog } from '../components/swap-and-suggest-dialog/swap-and-suggest-dialog';

/**
 * Pure DOM helpers shared by the SwapAndSuggestDialog mode specs (slot, swap, lighter).
 * Kept stateless so each spec keeps its own `setup()` factory per docs/architecture/testing.md.
 */
export interface DialogFixture {
  readonly fixture: ComponentFixture<SwapAndSuggestDialog>;
  readonly el: HTMLElement;
  readonly httpTesting: HttpTestingController;
}

/** All rendered suggestion rows, in DOM order. */
export function rows(el: HTMLElement): NodeListOf<Element> {
  return el.querySelectorAll('[data-testid="swap-suggest-row"]');
}

/** Clicks the `index`-th element carrying `testId` (rows, Shuffle, …). */
export function click(el: HTMLElement, testId: string, index = 0): void {
  const button = el.querySelectorAll<HTMLButtonElement>(`[data-testid="${testId}"]`)[index];
  if (!button) throw new Error(`No element with data-testid="${testId}" (index ${index})`);
  button.click();
}
