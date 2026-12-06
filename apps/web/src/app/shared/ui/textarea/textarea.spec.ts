import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField, MAX_LENGTH, metadata, required } from '@angular/forms/signals';

import { ZenTextarea } from './textarea';

describe('ZenTextarea', () => {
  @Component({
    selector: 'zen-textarea-host',
    template: `
      <zen-textarea hint="Optional tip" id="step-instruction" label="Instruction" [formField]="form.instruction" />
    `,
    imports: [ZenTextarea, FormField],
  })
  class HostComponent {
    readonly model = signal({ instruction: '' });
    readonly form = form(this.model, path => {
      required(path.instruction, { message: 'Instruction is required' });
      metadata(path.instruction, MAX_LENGTH, () => 600);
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

    expect(label.getAttribute('for')).toBe('step-instruction');
    expect(label.textContent).toContain('Instruction');
    expect(textarea.getAttribute('maxlength')).toBe('600');
    expect(textarea.required).toBe(true);

    textarea.value = 'Simmer gently.';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(component.model().instruction).toBe('Simmer gently.');

    textarea.value = '';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('zen-hint[data-severity="error"]')?.textContent?.trim()).toBe(
      'Instruction is required'
    );
  });
});
