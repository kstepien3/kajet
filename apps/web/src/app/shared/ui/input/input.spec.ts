import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField, required } from '@angular/forms/signals';

import { ZenInput } from './input';

describe('ZenInput', () => {
  @Component({
    template: `
      <zen-input clearable id="recipe-title" label="Recipe title" [formField]="form.title">
        <ng-template #error let-err>{{ err.kind }}</ng-template>
      </zen-input>
    `,
    imports: [ZenInput, FormField],
    changeDetection: ChangeDetectionStrategy.OnPush,
  })
  class HostComponent {
    readonly model = signal({ title: '' });
    readonly form = form(this.model, path => {
      required(path.title);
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
      'required'
    );
  });
});
