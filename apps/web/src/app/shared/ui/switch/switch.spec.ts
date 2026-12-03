import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField } from '@angular/forms/signals';

import { ZenSwitch } from './switch';

describe('ZenSwitch', () => {
  @Component({
    template: '<zen-switch id="macro-mode" label="Macro Mode" [formField]="form.macroMode" />',
    imports: [ZenSwitch, FormField],
    changeDetection: ChangeDetectionStrategy.OnPush,
  })
  class HostComponent {
    readonly model = signal({ macroMode: false });
    readonly form = form(this.model);
  }

  @Component({
    template: '<zen-switch ariaLabel="Standalone" id="start-switch" label="Start Label" labelPosition="start" />',
    imports: [ZenSwitch],
    changeDetection: ChangeDetectionStrategy.OnPush,
  })
  class StartHostComponent {}

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent, StartHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const switchButton = fixture.nativeElement.querySelector('button[role="switch"]') as HTMLButtonElement;

    return { fixture, component: fixture.componentInstance, switchButton };
  }

  it('should toggle state on click and keyboard Space/Arrow keys with accessible aria-checked', async () => {
    const { fixture, component, switchButton } = await setup();

    expect(switchButton.getAttribute('aria-checked')).toBe('false');

    switchButton.click();
    await fixture.whenStable();

    expect(component.model().macroMode).toBe(true);
    expect(switchButton.getAttribute('aria-checked')).toBe('true');

    switchButton.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    await fixture.whenStable();

    expect(component.model().macroMode).toBe(false);
    expect(switchButton.getAttribute('aria-checked')).toBe('false');
  });

  it('should support labelPosition start and ariaLabel attributes', async () => {
    await setup();
    const startFixture = TestBed.createComponent(StartHostComponent);
    await startFixture.whenStable();

    const switchHost = startFixture.nativeElement.querySelector('zen-switch');
    const switchBtn = startFixture.nativeElement.querySelector('button[role="switch"]');
    expect(switchHost?.getAttribute('data-label-position')).toBe('start');
    expect(switchBtn?.getAttribute('aria-label')).toBe('Standalone');
  });
});
