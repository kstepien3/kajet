import { TestBed } from '@angular/core/testing';

import { provideTestAppEnv } from '@/core';

import { AddRecipeDialog } from './add-recipe-dialog';

describe('AddRecipeDialog', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [AddRecipeDialog],
      providers: [provideTestAppEnv()],
    }).compileComponents();

    const fixture = TestBed.createComponent(AddRecipeDialog);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('should render all four recipe import tabs disabled with the next-slice notice', async () => {
    const { el } = await setup();

    const tabs = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs.length).toBe(4);
    expect(tabs.every(tab => tab.disabled)).toBe(true);
    expect(tabs.map(tab => tab.textContent?.trim())).toEqual(['Link', 'PDF', 'Photo', 'Manual']);

    const notice = el.querySelector('[data-testid="add-recipe-dialog-placeholder"]');
    expect(notice?.textContent).toContain('New Recipe');
    expect(notice?.textContent).toContain('Recipe creation and AI import flows arrive in the next slice.');
  });
});
