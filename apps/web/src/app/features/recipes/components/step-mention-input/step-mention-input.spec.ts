import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField, required } from '@angular/forms/signals';
import type { StepMentionIngredientInput } from '@kajet/nutrition-engine';

import { StepMentionInput } from './step-mention-input';

describe('StepMentionInput', () => {
  const defaultIngredients: readonly StepMentionIngredientInput[] = [
    { id: 'ing-1', name: 'Apple', unit: 'pcs', unitLabel: 'pcs' },
    { id: 'ing-2', name: 'Onion', unit: 'g', unitLabel: 'g' },
  ];

  async function setup(options?: {
    initialValue?: string;
    ingredients?: readonly StepMentionIngredientInput[];
    hint?: string;
  }) {
    @Component({
      imports: [StepMentionInput, FormField],
      template: `
        <app-step-mention-input
          ariaLabel="Step description"
          id="test-step-mention"
          placeholder="Concise actionable description..."
          [formField]="stepForm.instruction"
          [hint]="hint()"
          [ingredients]="ingredients()"
        />
      `,
    })
    class HostComponent {
      readonly model = signal({ instruction: options?.initialValue ?? '' });
      readonly ingredients = signal(options?.ingredients ?? defaultIngredients);
      readonly hint = signal(options?.hint ?? '');
      readonly stepForm = form(this.model, path => {
        required(path.instruction, { message: 'Step description is required' });
      });
    }

    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const mentionInput = fixture.debugElement.children[0]?.componentInstance as StepMentionInput;
    const surface = el.querySelector<HTMLDivElement>('[data-testid="step-mention-editor"]');
    if (!surface) throw new Error('Expected mention editor surface');

    return { fixture, host: fixture.componentInstance, el, mentionInput, surface };
  }

  it('should render inline mentions, open quantity popover to adjust +/-/remove, and sync with Signal Forms', async () => {
    const { fixture, host, el, surface } = await setup({
      initialValue: 'Cut @{ing:ing-2|80} and @{ing:ing-1} in half.',
      hint: 'Tip: type @ to link ingredients',
    });

    expect(el.textContent).toContain('Tip: type @ to link ingredients');
    const tokens = surface.querySelectorAll<HTMLElement>('.step-mention-token');
    expect(tokens.length).toBe(2);
    expect(tokens[0]?.textContent).toBe('@80 g Onion');
    expect(tokens[1]?.textContent).toBe('@Apple');

    tokens[0]?.click();
    await fixture.whenStable();

    const popover = el.querySelector('[data-testid="step-mention-popover"]');
    expect(popover).not.toBeNull();
    expect(popover?.textContent).toContain('Onion');

    el.querySelector<HTMLButtonElement>('[data-testid="step-mention-qty-increase"]')?.click();
    await fixture.whenStable();
    expect(host.model().instruction).toBe('Cut @{ing:ing-2|90} and @{ing:ing-1} in half.');
    expect(surface.querySelectorAll('.step-mention-token')[0]?.textContent).toBe('@90 g Onion');

    el.querySelector<HTMLButtonElement>('[data-testid="step-mention-qty-decrease"]')?.click();
    await fixture.whenStable();
    expect(host.model().instruction).toBe('Cut @{ing:ing-2|80} and @{ing:ing-1} in half.');

    const qtyInput = el.querySelector<HTMLInputElement>('[data-testid="step-mention-qty-input"] input');
    if (qtyInput) {
      qtyInput.value = '55';
      qtyInput.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
    expect(host.model().instruction).toBe('Cut @{ing:ing-2|55} and @{ing:ing-1} in half.');

    el.querySelector<HTMLButtonElement>('[data-testid="step-mention-remove"]')?.click();
    await fixture.whenStable();
    expect(el.querySelector('[data-testid="step-mention-popover"]')).toBeNull();
    expect(host.model().instruction).toBe('Cut  and @{ing:ing-1} in half.');
  });

  it('should insert @ingredient via insertIngredient, update on rename, and support atomic Backspace deletion', async () => {
    const { fixture, host, mentionInput, surface } = await setup({ initialValue: 'Chop ' });

    mentionInput.insertIngredient('ing-1');
    await fixture.whenStable();

    expect(host.model().instruction).toBe('Chop @{ing:ing-1} ');
    expect(surface.querySelector('.step-mention-token')?.textContent).toBe('@Apple');

    host.ingredients.set([
      { id: 'ing-1', name: 'Green Apple', unit: 'pcs', unitLabel: 'pcs' },
      { id: 'ing-2', name: 'Onion', unit: 'g', unitLabel: 'g' },
    ]);
    await fixture.whenStable();
    expect(surface.querySelector('.step-mention-token')?.textContent).toBe('@Green Apple');

    const tokenEl = surface.querySelector('.step-mention-token');
    const textAfter = tokenEl?.nextSibling;
    const selection = window.getSelection();
    if (selection && textAfter) {
      const range = document.createRange();
      range.setStart(textAfter, 0);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    surface.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    await fixture.whenStable();

    expect(host.model().instruction).toBe('Chop  ');
    expect(surface.querySelectorAll('.step-mention-token').length).toBe(0);
  });

  it('should show @ autocomplete list and insert selected option on Enter', async () => {
    const { fixture, host, el, surface } = await setup({ initialValue: '' });

    const textNode = document.createTextNode('Add @oni');
    surface.replaceChildren(textNode);
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.setStart(textNode, textNode.length);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
    }

    surface.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();

    const menu = el.querySelector('[data-testid="step-mention-autocomplete"]');
    expect(menu).not.toBeNull();
    expect(menu?.querySelectorAll('[role="option"]').length).toBe(1);
    expect(menu?.textContent).toContain('@Onion');

    surface.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="step-mention-autocomplete"]')).toBeNull();
    expect(host.model().instruction).toBe('Add @{ing:ing-2} ');
  });
});
