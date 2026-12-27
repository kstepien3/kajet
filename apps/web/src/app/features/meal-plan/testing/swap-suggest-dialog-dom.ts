import type { HttpTestingController } from '@angular/common/http/testing';
import type { ComponentFixture } from '@angular/core/testing';

import type { SwapAndSuggestDialog } from '../components/swap-and-suggest-dialog/swap-and-suggest-dialog';

export interface DialogFixture {
  readonly fixture: ComponentFixture<SwapAndSuggestDialog>;
  readonly el: HTMLElement;
  readonly httpTesting: HttpTestingController;
}

export function rows(el: HTMLElement): NodeListOf<Element> {
  return el.querySelectorAll('[data-testid="swap-suggest-row"]');
}

export function click(el: HTMLElement, testId: string, index = 0): void {
  const button = el.querySelectorAll<HTMLButtonElement>(`[data-testid="${testId}"]`)[index];
  if (!button) throw new Error(`No element with data-testid="${testId}" (index ${index})`);
  button.click();
}
