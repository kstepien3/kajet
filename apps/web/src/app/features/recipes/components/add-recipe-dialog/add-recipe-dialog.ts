import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { ZEN_DIALOG_REF, type ZenDialogRef } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import { CameraIcon, ChefHatIcon, FileTextIcon, LinkIcon, PenLineIcon } from '@ui/icon/icons';

interface AddRecipeTabOption {
  readonly id: 'link' | 'pdf' | 'photo' | 'manual';
  readonly labelKey: string;
  readonly icon: string;
  readonly disabled: boolean;
}

@Component({
  selector: 'app-add-recipe-dialog',
  imports: [TranslocoPipe, ZenIcon],
  templateUrl: './add-recipe-dialog.html',
  styleUrl: './add-recipe-dialog.scss',
})
export class AddRecipeDialog {
  protected readonly chefIcon = ChefHatIcon;

  protected readonly tabs: readonly AddRecipeTabOption[] = [
    { id: 'link', labelKey: marker('ADD_RECIPE_DIALOG.TAB_LINK'), icon: LinkIcon, disabled: true },
    { id: 'pdf', labelKey: marker('ADD_RECIPE_DIALOG.TAB_PDF'), icon: FileTextIcon, disabled: true },
    { id: 'photo', labelKey: marker('ADD_RECIPE_DIALOG.TAB_PHOTO'), icon: CameraIcon, disabled: true },
    { id: 'manual', labelKey: marker('ADD_RECIPE_DIALOG.TAB_MANUAL'), icon: PenLineIcon, disabled: false },
  ];

  readonly #dialogRef = inject<ZenDialogRef<void>>(ZEN_DIALOG_REF, { optional: true });
  readonly #router = inject(Router);

  protected selectTab(tab: AddRecipeTabOption): void {
    if (tab.disabled) return;
    if (tab.id === 'manual') {
      this.#dialogRef?.close();
      void this.#router.navigate(['/recipes', 'new']);
    }
  }
}
