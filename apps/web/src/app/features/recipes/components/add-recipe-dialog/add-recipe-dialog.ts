import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { ZenIcon } from '@ui/icon';
import { CameraIcon, ChefHatIcon, FileTextIcon, LinkIcon, PenLineIcon } from '@ui/icon/icons';

interface AddRecipeTabOption {
  readonly id: 'link' | 'pdf' | 'photo' | 'manual';
  readonly labelKey: string;
  readonly icon: string;
}

@Component({
  selector: 'app-add-recipe-dialog',
  imports: [TranslocoPipe, ZenIcon],
  templateUrl: './add-recipe-dialog.html',
  styleUrl: './add-recipe-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddRecipeDialog {
  protected readonly chefIcon = ChefHatIcon;

  protected readonly tabs: readonly AddRecipeTabOption[] = [
    { id: 'link', labelKey: marker('ADD_RECIPE_DIALOG.TAB_LINK'), icon: LinkIcon },
    { id: 'pdf', labelKey: marker('ADD_RECIPE_DIALOG.TAB_PDF'), icon: FileTextIcon },
    { id: 'photo', labelKey: marker('ADD_RECIPE_DIALOG.TAB_PHOTO'), icon: CameraIcon },
    { id: 'manual', labelKey: marker('ADD_RECIPE_DIALOG.TAB_MANUAL'), icon: PenLineIcon },
  ];
}
