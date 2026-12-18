import { booleanAttribute, Component, computed, ElementRef, inject, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { ZenButton } from '@ui/button';
import { ZenIcon } from '@ui/icon';
import { MoreVerticalIcon, Trash2Icon, UtensilsCrossedIcon } from '@ui/icon/icons';

@Component({
  selector: 'app-meal-more-menu',
  imports: [TranslocoPipe, ZenButton, ZenIcon],
  templateUrl: './meal-more-menu.html',
  styleUrl: './meal-more-menu.scss',
  host: {
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class MealMoreMenu {
  readonly eatingOut = input(false, { transform: booleanAttribute });
  /** Hides the Eating Out item for read-only (deleted-recipe) rows. */
  readonly allowEatingOut = input(true, { transform: booleanAttribute });

  readonly toggleEatingOut = output<void>();
  readonly remove = output<void>();

  readonly open = signal(false);

  protected readonly moreIcon = MoreVerticalIcon;
  protected readonly utensilsIcon = UtensilsCrossedIcon;
  protected readonly trashIcon = Trash2Icon;

  protected readonly toggleLabel = computed(() =>
    this.eatingOut() ? marker('MEAL_PLAN.EATING_OUT_RESTORE') : marker('MEAL_PLAN.EATING_OUT_MARK')
  );

  readonly #elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  toggle(): void {
    this.open.update(value => !value);
  }

  onToggleEatingOut(): void {
    this.open.set(false);
    this.toggleEatingOut.emit();
  }

  onRemove(): void {
    this.open.set(false);
    this.remove.emit();
  }

  onDocumentClick(event: Event): void {
    if (!this.open()) return;
    const target = event.target;
    if (target instanceof Node && !this.#elementRef.nativeElement.contains(target)) {
      this.open.set(false);
    }
  }
}
