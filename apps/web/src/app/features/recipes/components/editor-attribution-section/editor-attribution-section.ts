import { Component, input, output } from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { TranslocoPipe } from '@jsverse/transloco';

import type { RecipeOriginType } from '@kajet/shared-contracts';
import { ZenAlert } from '@ui/alert';
import { ZenIcon } from '@ui/icon';
import { HeartIcon, LockIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenSegmented, ZenSegmentedItem } from '@ui/segmented';

@Component({
  selector: 'app-editor-attribution-section',
  imports: [TranslocoPipe, FormField, ZenAlert, ZenIcon, ZenInput, ZenSegmented, ZenSegmentedItem],
  templateUrl: './editor-attribution-section.html',
  styleUrl: './editor-attribution-section.scss',
})
export class EditorAttributionSection {
  readonly sourceType = input.required<RecipeOriginType>();
  readonly sourceAuthorField = input.required<FieldTree<string>>();
  readonly sourceAuthorUrlField = input.required<FieldTree<string>>();
  readonly sourceUrlField = input.required<FieldTree<string>>();

  readonly sourceTypeChange = output<RecipeOriginType>();

  protected readonly heartIcon = HeartIcon;
  protected readonly lockIcon = LockIcon;
}
