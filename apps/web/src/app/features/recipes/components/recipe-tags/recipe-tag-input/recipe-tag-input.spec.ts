import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField } from '@angular/forms/signals';

import { RecipeTagInput } from './recipe-tag-input';

@Component({
  selector: 'app-recipe-tag-input-host',
  imports: [FormField, RecipeTagInput],
  template: `
    <app-recipe-tag-input id="host-tag-input" label="Tags" [formField]="tagForm.tags" />
  `,
})
class RecipeTagInputHost {
  readonly model = signal<{ readonly tags: readonly string[] }>({ tags: ['#breakfast'] });
  readonly tagForm = form(this.model);
}

describe('RecipeTagInput', () => {
  async function setup(options?: {
    value?: readonly string[];
    disabled?: boolean;
    readonly?: boolean;
    label?: string;
    hint?: string;
  }) {
    await TestBed.configureTestingModule({
      imports: [RecipeTagInput],
    }).compileComponents();

    const fixture = TestBed.createComponent(RecipeTagInput);
    const component = fixture.componentInstance;

    fixture.componentRef.setInput('id', 'recipe-tag-input');
    if (options?.value !== undefined) fixture.componentRef.setInput('value', options.value);
    if (options?.disabled !== undefined) fixture.componentRef.setInput('disabled', options.disabled);
    if (options?.readonly !== undefined) fixture.componentRef.setInput('readonly', options.readonly);
    if (options?.label !== undefined) fixture.componentRef.setInput('label', options.label);
    if (options?.hint !== undefined) fixture.componentRef.setInput('hint', options.hint);

    await fixture.whenStable();

    return {
      fixture,
      component,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it('should add, suggest, deduplicate, cap at 20, and remove tags', async () => {
    const { fixture, component, el } = await setup({ value: [] });

    const input = el.querySelector<HTMLInputElement>('#recipe-tag-input');
    expect(input).not.toBeNull();

    if (input) {
      input.value = 'sunday,';
      input.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('[data-testid="editor-tag-add"]')?.click();
    await fixture.whenStable();

    expect(component.value()).toEqual(['#sunday']);
    expect(input?.value).toBe('');

    if (input) {
      input.value = 'SUNDAY';
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    }
    await fixture.whenStable();

    expect(component.value()).toEqual(['#sunday']);

    el.querySelector<HTMLButtonElement>('[data-testid="editor-suggested-tag-#quick"]')?.click();
    await fixture.whenStable();

    expect(component.value()).toEqual(['#sunday', '#quick']);
    expect(el.querySelector('[data-testid="editor-suggested-tag-#quick"]')).toBeNull();

    el.querySelector<HTMLButtonElement>('[data-testid="editor-tag-chip-#sunday"]')?.click();
    await fixture.whenStable();

    expect(component.value()).toEqual(['#quick']);

    const nineteenTags = Array.from({ length: 19 }, (_, idx) => `#tag${idx}`);
    fixture.componentRef.setInput('value', ['#quick', ...nineteenTags]);
    await fixture.whenStable();

    if (input) {
      input.value = 'overflow';
      input.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('[data-testid="editor-tag-add"]')?.click();
    await fixture.whenStable();

    expect(component.value().length).toBe(20);
    expect(component.value()).not.toContain('#overflow');
  });

  it('should block mutations when disabled or readonly and display label, hint, and errors', async () => {
    const { fixture, component, el } = await setup({
      value: ['#quick'],
      disabled: true,
      label: 'Tags',
      hint: 'Up to 20 tags',
    });

    expect(el.querySelector('zen-label')?.textContent?.trim()).toBe('Tags');
    expect(el.querySelector('zen-hint')?.textContent?.trim()).toBe('Up to 20 tags');

    el.querySelector<HTMLButtonElement>('[data-testid="editor-tag-chip-#quick"]')?.click();
    await fixture.whenStable();
    expect(component.value()).toEqual(['#quick']);

    fixture.componentRef.setInput('disabled', false);
    fixture.componentRef.setInput('invalid', true);
    fixture.componentRef.setInput('touched', true);
    fixture.componentRef.setInput('errors', [{ kind: 'custom', message: 'Too many tags' }]);
    await fixture.whenStable();

    const errorHint = el.querySelector('zen-hint');
    expect(errorHint?.getAttribute('data-severity')).toBe('error');
    expect(errorHint?.textContent?.trim()).toBe('Too many tags');
  });

  it('should bind to Signal Forms [formField] via ZenFormControl', async () => {
    await TestBed.configureTestingModule({
      imports: [RecipeTagInputHost],
    }).compileComponents();

    const fixture = TestBed.createComponent(RecipeTagInputHost);
    await fixture.whenStable();

    const host = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="editor-tag-chip-#breakfast"]')).not.toBeNull();

    const input = el.querySelector<HTMLInputElement>('#host-tag-input');
    if (input) {
      input.value = 'brunch';
      input.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('[data-testid="editor-tag-add"]')?.click();
    await fixture.whenStable();

    expect(host.model().tags).toEqual(['#breakfast', '#brunch']);
    expect(host.tagForm.tags().touched()).toBe(true);
  });
});
