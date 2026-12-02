import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField } from '@angular/forms/signals';

import { ZenSelect } from './select';

describe('ZenSelect', () => {
  @Component({
    template: `
      <zen-select id="unit-system" label="Unit system" [formField]="form.unitSystem">
        <option value="metric">Metric (g, ml)</option>
        <option value="imperial">Imperial (oz, fl oz)</option>
      </zen-select>
    `,
    imports: [ZenSelect, FormField],
    changeDetection: ChangeDetectionStrategy.OnPush,
  })
  class HostComponent {
    readonly model = signal({ unitSystem: 'metric' });
    readonly form = form(this.model);
  }

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;

    return { fixture, component: fixture.componentInstance, select };
  }

  it('should reflect initial value and update Signal Forms model on change', async () => {
    const { fixture, component, select } = await setup();

    expect(select.value).toBe('metric');

    select.value = 'imperial';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(component.model().unitSystem).toBe('imperial');
  });
});
