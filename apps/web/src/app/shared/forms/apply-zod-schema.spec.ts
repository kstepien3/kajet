import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { form, FormField, MAX_LENGTH, MAX_NUMBER, MIN_LENGTH, MIN_NUMBER, REQUIRED } from '@angular/forms/signals';
import { z } from 'zod';

import { ZenInput } from '@ui/input';
import { ZenSelect } from '@ui/select';

import { applyZodSchema } from './apply-zod-schema';

const FixtureSchema = z.object({
  title: z.string().trim().min(1).max(80),
  nickname: z.string().min(3).max(10),
  role: z.enum(['admin', 'user']),
  contactEmail: z.string().trim().email(),
  language: z.enum(['en', 'pl']).default('en'),
  kcalGoal: z.number().int().nonnegative().max(20000).nullable(),
  carbsGoal: z.number().nonnegative().max(2000).nullable(),
  note: z.string().nullable(),
});

type FixtureModel = z.infer<typeof FixtureSchema>;

describe('applyZodSchema', () => {
  @Component({
    template: `
      <zen-input id="title" label="Title" [formField]="testForm.title" />
      <zen-input id="nickname" label="Nickname" [formField]="testForm.nickname" />
      <zen-select id="role" label="Role" [formField]="testForm.role">
        <option value="admin">Admin</option>
        <option value="user">User</option>
      </zen-select>
      <zen-input id="kcal-goal" label="Calories" type="number" [formField]="testForm.kcalGoal" />
      <zen-input id="carbs-goal" label="Carbs" type="number" [formField]="testForm.carbsGoal" />
    `,
    imports: [ZenInput, ZenSelect, FormField],
  })
  class HostComponent {
    readonly model = signal<FixtureModel>({
      title: 'Hello',
      nickname: 'abc',
      role: 'admin',
      contactEmail: 'ana@kajet.local',
      language: 'en',
      kcalGoal: null,
      carbsGoal: null,
      note: null,
    });

    readonly testForm = form(this.model, schemaPath => applyZodSchema(schemaPath, FixtureSchema));
  }

  async function setup() {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    return { fixture, host: fixture.componentInstance };
  }

  function input(fixture: ComponentFixture<HostComponent>, id: string): HTMLInputElement {
    const root: HTMLElement = fixture.nativeElement;
    const element = root.querySelector<HTMLInputElement>(`#${id}`);
    if (!element) throw new Error(`Expected #${id} input`);
    return element;
  }

  it('should register REQUIRED metadata when the field is non-nullable', async () => {
    const { host } = await setup();

    expect(host.testForm.title().metadata(REQUIRED)?.()).toBe(true);
    expect(host.testForm.nickname().metadata(REQUIRED)?.()).toBe(true);
    expect(host.testForm.role().metadata(REQUIRED)?.()).toBe(true);
    expect(host.testForm.contactEmail().metadata(REQUIRED)?.()).toBe(true);
    expect(host.testForm.language().hasMetadata(REQUIRED)).toBe(false);
    expect(host.testForm.kcalGoal().hasMetadata(REQUIRED)).toBe(false);
    expect(host.testForm.carbsGoal().hasMetadata(REQUIRED)).toBe(false);
    expect(host.testForm.note().hasMetadata(REQUIRED)).toBe(false);
  });

  it('should register numeric min and max metadata when the schema defines bounds', async () => {
    const { host } = await setup();

    expect(host.testForm.kcalGoal().metadata(MIN_NUMBER)?.()).toBe(0);
    expect(host.testForm.kcalGoal().metadata(MAX_NUMBER)?.()).toBe(20000);
    expect(host.testForm.carbsGoal().metadata(MIN_NUMBER)?.()).toBe(0);
    expect(host.testForm.carbsGoal().metadata(MAX_NUMBER)?.()).toBe(2000);
  });

  it('should register length metadata when the schema defines bounds', async () => {
    const { host } = await setup();

    expect(host.testForm.title().metadata(MAX_LENGTH)?.()).toBe(80);
    expect(host.testForm.nickname().metadata(MIN_LENGTH)?.()).toBe(3);
    expect(host.testForm.nickname().metadata(MAX_LENGTH)?.()).toBe(10);
  });

  it('should propagate required and maxLength metadata when the field is constrained', async () => {
    const { fixture } = await setup();

    expect(input(fixture, 'title').required).toBe(true);
    expect(input(fixture, 'title').getAttribute('maxlength')).toBe('80');

    const root: HTMLElement = fixture.nativeElement;
    const role = root.querySelector<HTMLSelectElement>('#role');
    if (!role) throw new Error('Expected #role select');
    expect(role.required).toBe(true);

    expect(input(fixture, 'kcal-goal').required).toBe(false);
  });

  it('should propagate numeric min and max metadata when the field has bounds', async () => {
    const { fixture } = await setup();

    expect(input(fixture, 'kcal-goal').getAttribute('min')).toBe('0');
    expect(input(fixture, 'kcal-goal').getAttribute('max')).toBe('20000');
    expect(input(fixture, 'carbs-goal').getAttribute('min')).toBe('0');
    expect(input(fixture, 'carbs-goal').getAttribute('max')).toBe('2000');
  });

  it('should validate with the translated Zod schema when the value is invalid', async () => {
    const { fixture, host } = await setup();

    host.model.update(model => ({ ...model, title: '' }));
    await fixture.whenStable();

    const messages = host.testForm
      .title()
      .errors()
      .map(error => error.message);
    expect(messages).toContain('This field is required');
  });

  it('should map a malformed email to the invalid-email message when the format is wrong', async () => {
    const { fixture, host } = await setup();

    host.model.update(model => ({ ...model, contactEmail: 'not-an-email' }));
    await fixture.whenStable();

    const messages = host.testForm
      .contactEmail()
      .errors()
      .map(error => error.message);
    expect(messages).toContain('Enter a valid email address');
  });

  it('should render the required marker when the field is required', async () => {
    const { fixture } = await setup();

    const root: HTMLElement = fixture.nativeElement;
    const titleLabel = root.querySelector('label[for="title"]');
    const kcalLabel = root.querySelector('label[for="kcal-goal"]');

    expect(titleLabel?.textContent).toContain('*');
    expect(kcalLabel?.textContent).not.toContain('*');
  });
});
