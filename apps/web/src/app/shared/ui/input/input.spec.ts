import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField, MAX_LENGTH, metadata, required } from '@angular/forms/signals';

import { ZenInput } from './input';

describe('ZenInput', () => {
  @Component({
    template: `
      <zen-input
        clearable
        hint="Keep it short"
        id="recipe-title"
        inputmode="numeric"
        label="Recipe title"
        [formField]="form.title"
      />
    `,
    imports: [ZenInput, FormField],
  })
  class HostComponent {
    readonly model = signal({ title: '' });
    readonly form = form(this.model, path => {
      required(path.title, { message: 'Title is required' });
      metadata(path.title, MAX_LENGTH, () => 80);
    });
  }

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    const label = fixture.nativeElement.querySelector('label') as HTMLLabelElement;

    return { fixture, component: fixture.componentInstance, input, label };
  }

  it('should bind label, update Signal Forms model on input, and show validation errors when touched', async () => {
    const { fixture, component, input, label } = await setup();

    expect(label.getAttribute('for')).toBe('recipe-title');
    expect(label.textContent).toContain('Recipe title');
    expect(fixture.nativeElement.querySelector('zen-hint')?.textContent?.trim()).toBe('Keep it short');

    input.value = 'Tomato Soup';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(component.model().title).toBe('Tomato Soup');

    const clearBtn = fixture.nativeElement.querySelector('.zen-input-clear-btn') as HTMLButtonElement;
    expect(clearBtn).not.toBeNull();
    clearBtn.click();
    await fixture.whenStable();

    expect(component.model().title).toBe('');
    expect(fixture.nativeElement.querySelector('zen-hint[data-severity="error"]')?.textContent?.trim()).toBe(
      'Title is required'
    );
  });

  it('should reflect MAX_LENGTH metadata when the field has a max length', async () => {
    const { input } = await setup();

    expect(input.getAttribute('maxlength')).toBe('80');
  });

  it('should reflect the inputmode hint on the native input', async () => {
    const { input } = await setup();

    expect(input.getAttribute('inputmode')).toBe('numeric');
  });
});
