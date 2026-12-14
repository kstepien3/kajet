import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField, MAX_LENGTH, metadata, required } from '@angular/forms/signals';

import { ZenTextarea } from './textarea';

describe('ZenTextarea', () => {
  @Component({
    selector: 'zen-textarea-host',
    template: `
      <zen-textarea hint="Optional tip" id="step-text" label="Description" [formField]="form.stepText" />
    `,
    imports: [ZenTextarea, FormField],
  })
  class HostComponent {
    readonly model = signal({ stepText: '' });
    readonly form = form(this.model, path => {
      required(path.stepText, { message: 'Description is required' });
      metadata(path.stepText, MAX_LENGTH, () => 600);
    });
  }

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    const label = fixture.nativeElement.querySelector('label') as HTMLLabelElement;

    return { fixture, component: fixture.componentInstance, textarea, label };
  }

  it('should bind label, update Signal Forms model on input, and display validation errors', async () => {
    const { fixture, component, textarea, label } = await setup();

    expect(label.getAttribute('for')).toBe('step-text');
    expect(label.textContent).toContain('Description');
    expect(textarea.getAttribute('maxlength')).toBe('600');
    expect(textarea.required).toBe(true);

    textarea.value = 'Simmer gently.';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(component.model().stepText).toBe('Simmer gently.');

    textarea.value = '';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('zen-hint[data-severity="error"]')?.textContent?.trim()).toBe(
      'Description is required'
    );
  });
});
