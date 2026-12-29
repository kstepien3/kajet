import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField, required } from '@angular/forms/signals';

import type { MealSlot } from '@kajet/shared-contracts';

import { MealSlotPicker } from './meal-slot-picker';

describe('MealSlotPicker', () => {
  @Component({
    template: `
      <app-meal-slot-picker
        hint="Optional default meal slot"
        label="Default slot"
        [formField]="recipeForm.defaultSlot"
      />
      <app-meal-slot-picker
        label="Meal slot"
        testIdPrefix="required-slot-picker"
        [formField]="recipeForm.requiredSlot"
      />
    `,
    imports: [MealSlotPicker, FormField],
  })
  class FormHostComponent {
    readonly model = signal<{ defaultSlot: MealSlot | null; requiredSlot: MealSlot | null }>({
      defaultSlot: 'breakfast',
      requiredSlot: null,
    });
    readonly recipeForm = form(this.model, path => {
      required(path.requiredSlot, { message: 'Slot is required' });
    });
  }

  async function setupForm() {
    await TestBed.configureTestingModule({
      imports: [FormHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(FormHostComponent);
    await fixture.whenStable();

    return {
      fixture,
      component: fixture.componentInstance,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  async function setupStandalone(inputs?: {
    value?: MealSlot | null;
    showAll?: boolean;
    disabled?: boolean;
    readonly?: boolean;
    testIdPrefix?: string;
  }) {
    await TestBed.configureTestingModule({
      imports: [MealSlotPicker],
    }).compileComponents();

    const fixture = TestBed.createComponent(MealSlotPicker);
    if (inputs?.value !== undefined) fixture.componentRef.setInput('value', inputs.value);
    if (inputs?.showAll !== undefined) fixture.componentRef.setInput('showAll', inputs.showAll);
    if (inputs?.disabled !== undefined) fixture.componentRef.setInput('disabled', inputs.disabled);
    if (inputs?.readonly !== undefined) fixture.componentRef.setInput('readonly', inputs.readonly);
    if (inputs?.testIdPrefix !== undefined) fixture.componentRef.setInput('testIdPrefix', inputs.testIdPrefix);
    await fixture.whenStable();

    return {
      fixture,
      instance: fixture.componentInstance,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it('should bind to Signal Forms, update model on click, and toggle back to null when optional', async () => {
    const { fixture, component, el } = await setupForm();

    expect(el.textContent).toContain('Default slot');
    expect(el.textContent).toContain('Optional default meal slot');

    const breakfastBtn = el.querySelector<HTMLButtonElement>('[data-testid="meal-slot-picker-breakfast"]');
    const supperBtn = el.querySelector<HTMLButtonElement>('[data-testid="meal-slot-picker-supper"]');
    expect(breakfastBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(supperBtn?.getAttribute('aria-pressed')).toBe('false');

    supperBtn?.click();
    await fixture.whenStable();

    expect(component.model().defaultSlot).toBe('supper');
    expect(supperBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(breakfastBtn?.getAttribute('aria-pressed')).toBe('false');

    supperBtn?.click();
    await fixture.whenStable();

    expect(component.model().defaultSlot).toBeNull();
    expect(supperBtn?.getAttribute('aria-pressed')).toBe('false');
  });

  it('should keep active slot selected when required and show validation errors after touch', async () => {
    const { fixture, component, el } = await setupForm();

    component.recipeForm.requiredSlot().markAsTouched();
    await fixture.whenStable();

    expect(el.textContent).toContain('Slot is required');

    const lunchBtn = el.querySelector<HTMLButtonElement>('[data-testid="required-slot-picker-lunch_dinner"]');
    lunchBtn?.click();
    await fixture.whenStable();

    expect(component.model().requiredSlot).toBe('lunch_dinner');
    expect(el.textContent).not.toContain('Slot is required');

    lunchBtn?.click();
    await fixture.whenStable();

    expect(component.model().requiredSlot).toBe('lunch_dinner');
  });

  it('should support showAll filter mode with custom testIdPrefix', async () => {
    const { fixture, instance, el } = await setupStandalone({
      value: null,
      showAll: true,
      testIdPrefix: 'recipes-slot-filter',
    });

    const allBtn = el.querySelector<HTMLButtonElement>('[data-testid="recipes-slot-filter-all"]');
    const breakfastBtn = el.querySelector<HTMLButtonElement>('[data-testid="recipes-slot-filter-breakfast"]');
    expect(allBtn?.getAttribute('aria-pressed')).toBe('true');

    breakfastBtn?.click();
    await fixture.whenStable();

    expect(instance.value()).toBe('breakfast');
    expect(breakfastBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(allBtn?.getAttribute('aria-pressed')).toBe('false');

    breakfastBtn?.click();
    await fixture.whenStable();

    expect(instance.value()).toBe('breakfast');

    allBtn?.click();
    await fixture.whenStable();

    expect(instance.value()).toBeNull();
    expect(allBtn?.getAttribute('aria-pressed')).toBe('true');
  });

  it('should ignore clicks when disabled', async () => {
    const { fixture, instance, el } = await setupStandalone({ value: 'breakfast', disabled: true });

    el.querySelector<HTMLButtonElement>('[data-testid="meal-slot-picker-supper"]')?.click();
    await fixture.whenStable();

    expect(instance.value()).toBe('breakfast');
  });

  it('should ignore clicks when readonly', async () => {
    const { fixture, instance, el } = await setupStandalone({ value: 'breakfast', readonly: true });

    el.querySelector<HTMLButtonElement>('[data-testid="meal-slot-picker-supper"]')?.click();
    await fixture.whenStable();

    expect(instance.value()).toBe('breakfast');
  });

  it('should toggle multiple selectedSlots in multiple mode', async () => {
    await TestBed.configureTestingModule({
      imports: [MealSlotPicker],
    }).compileComponents();

    const fixture = TestBed.createComponent(MealSlotPicker);
    fixture.componentRef.setInput('multiple', true);
    fixture.componentRef.setInput('selectedSlots', ['breakfast']);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const breakfastBtn = el.querySelector<HTMLButtonElement>('[data-testid="meal-slot-picker-breakfast"]');
    const lunchBtn = el.querySelector<HTMLButtonElement>('[data-testid="meal-slot-picker-lunch_dinner"]');
    expect(breakfastBtn?.getAttribute('aria-pressed')).toBe('true');

    lunchBtn?.click();
    await fixture.whenStable();

    expect(fixture.componentInstance.selectedSlots()).toEqual(['breakfast', 'lunch_dinner']);
    expect(lunchBtn?.getAttribute('aria-pressed')).toBe('true');

    breakfastBtn?.click();
    await fixture.whenStable();

    expect(fixture.componentInstance.selectedSlots()).toEqual(['lunch_dinner']);
    expect(breakfastBtn?.getAttribute('aria-pressed')).toBe('false');
  });
});
