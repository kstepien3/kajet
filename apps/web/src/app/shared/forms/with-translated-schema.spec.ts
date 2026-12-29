import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, validateStandardSchema } from '@angular/forms/signals';
import { TranslocoService } from '@jsverse/transloco';

import { type Language, type UserPreferencesFields, UserPreferencesFieldsSchema } from '@kajet/shared-contracts';

import { withTranslatedSchema } from './with-translated-schema';

type TestFormModel = UserPreferencesFields;

describe('withTranslatedSchema', () => {
  @Component({
    template: '',
  })
  class HostComponent {
    readonly transloco = inject(TranslocoService);

    readonly model = signal<TestFormModel>({
      displayName: 'Ana',
      language: 'en',
      unitSystem: 'metric',
      dailyKcalGoal: null,
      dailyProteinGoal: null,
      dailyCarbsGoal: null,
      dailyFatGoal: null,
    });

    readonly translatedSchema = withTranslatedSchema(UserPreferencesFieldsSchema);

    readonly testForm = form(this.model, schemaPath => {
      validateStandardSchema(schemaPath, this.translatedSchema);
    });
  }

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const host = fixture.componentInstance;

    return { fixture, host, transloco: host.transloco };
  }

  function messagesFor(host: HostComponent, field: keyof TestFormModel): string[] {
    const state = host.testForm[field]();
    return state
      .errors()
      .map(error => error.message)
      .filter((m): m is string => m !== undefined);
  }

  it('should map an empty string to the generic required message when the field is required', async () => {
    const { fixture, host } = await setup();

    host.model.update(model => ({ ...model, displayName: '' }));
    await fixture.whenStable();

    expect(messagesFor(host, 'displayName')).toContain('This field is required');
  });

  it('should treat a whitespace-only displayName as missing when it trims to empty', async () => {
    const { fixture, host } = await setup();

    host.model.update(model => ({ ...model, displayName: '   ' }));
    await fixture.whenStable();

    expect(messagesFor(host, 'displayName')).toContain('This field is required');
  });

  it('should map an over-long displayName to the max-length message when it exceeds the limit', async () => {
    const { fixture, host } = await setup();

    host.model.update(model => ({ ...model, displayName: 'x'.repeat(81) }));
    await fixture.whenStable();

    expect(messagesFor(host, 'displayName')).toContain('Can be at most 80 characters');
  });

  it('should interpolate min and max params when Zod reports numeric bounds', async () => {
    const { fixture, host } = await setup();

    host.model.update(model => ({ ...model, dailyKcalGoal: -1 }));
    await fixture.whenStable();
    expect(messagesFor(host, 'dailyKcalGoal')).toContain('Value must be at least 0');

    host.model.update(model => ({ ...model, dailyKcalGoal: 25000 }));
    await fixture.whenStable();
    expect(messagesFor(host, 'dailyKcalGoal')).toContain('Value must be at most 20000');
  });

  it('should map a non-integer kcal goal to the integer message when it has a fraction', async () => {
    const { fixture, host } = await setup();

    host.model.update(model => ({ ...model, dailyKcalGoal: 1850.5 }));
    await fixture.whenStable();

    expect(messagesFor(host, 'dailyKcalGoal')).toContain('Enter a whole number');
  });

  it('should map an out-of-enum value to the invalid-value message when the value is not allowed', async () => {
    const { fixture, host } = await setup();

    host.model.update(model => ({ ...model, language: 'de' as Language }));
    await fixture.whenStable();

    expect(messagesFor(host, 'language')).toContain('Invalid value');
  });

  it('should re-translate issues when the active language changes', async () => {
    const { fixture, host, transloco } = await setup();

    host.model.update(model => ({ ...model, displayName: '', dailyKcalGoal: -1 }));
    await fixture.whenStable();
    expect(messagesFor(host, 'displayName')).toContain('This field is required');
    expect(messagesFor(host, 'dailyKcalGoal')).toContain('Value must be at least 0');

    transloco.setActiveLang('pl');
    await fixture.whenStable();

    expect(messagesFor(host, 'displayName')).toContain('To pole jest wymagane');
    expect(messagesFor(host, 'dailyKcalGoal')).toContain('Wartość musi wynosić co najmniej 0');
  });
});
