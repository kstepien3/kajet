import { Component, input } from '@angular/core';
import { Field, FormField } from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';

import { ZenInput } from '@ui/input';

@Component({
  selector: 'app-profile-macro-goals-section',
  templateUrl: './profile-macro-goals-section.html',
  styleUrl: './profile-macro-goals-section.scss',
  imports: [FormField, TranslocoPipe, ZenInput],
})
export class ProfileMacroGoalsSection {
  readonly kcalGoal = input.required<Field<number | null>>();
  readonly proteinGoal = input.required<Field<number | null>>();
  readonly carbsGoal = input.required<Field<number | null>>();
  readonly fatGoal = input.required<Field<number | null>>();
}
