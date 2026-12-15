import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  formatStepMentionQuantity,
  getStepAmountIncrement,
  parseMentionQuantity,
  roundStepMentionQuantity,
  type StepMentionIngredientInput,
} from '@kajet/nutrition-engine';
import { ZenButton } from '@ui/button';
import { ZenFormControl } from '@ui/form-control';
import { ZenHint } from '@ui/hint';
import { ZenIcon } from '@ui/icon';
import { MinusIcon, PlusIcon, Trash2Icon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';

import {
  type CaretMentionMatch,
  createMentionSpan,
  detectMentionQueryAtCaret,
  findPreviousMentionOnBackspace,
  getMentionTokenTarget,
  insertMentionSpanInDom,
  removeMentionTokenAt,
  renderMentionDom,
  serializeMentionDom,
  updateMentionTokenQuantity,
} from './step-mention-dom';
import type { ActiveMentionPopover } from './step-mention-input.types';

@Component({
  selector: 'app-step-mention-input',
  imports: [TranslocoPipe, ZenButton, ZenHint, ZenIcon, ZenInput],
  templateUrl: './step-mention-input.html',
  styleUrl: './step-mention-input.scss',
  // Documented exception (docs/architecture/styling.md, Core Principle 6): mention
  // spans are created at runtime and never receive emulated-scoping attributes.
  // Every rule in this component's SCSS stays namespaced under the host selector.
  encapsulation: ViewEncapsulation.None,
  host: {
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
    '[attr.data-surface]': 'surface()',
  },
})
export class StepMentionInput extends ZenFormControl<string> {
  readonly value = model<string>('');
  readonly ingredients = input<readonly StepMentionIngredientInput[]>([]);
  readonly placeholder = input<string>('');
  readonly ariaLabel = input<string | null>(null);
  readonly surface = input<'card' | 'sunken' | null>(null);

  protected readonly editorSurface = viewChild<ElementRef<HTMLDivElement>>('editorSurface');
  protected readonly editorWrap = viewChild<ElementRef<HTMLDivElement>>('editorWrap');

  protected readonly autocompleteMatch = signal<CaretMentionMatch | null>(null);
  protected readonly activeSuggestionIndex = signal(0);
  protected readonly activePopover = signal<ActiveMentionPopover | null>(null);
  protected readonly isFocused = signal(false);

  protected readonly filteredIngredients = computed(() => {
    const match = this.autocompleteMatch();
    if (!match) return [];
    const term = match.query.trim().toLowerCase();
    const list = this.ingredients();
    if (!term) return list;
    return list.filter(ing => ing.name.toLowerCase().includes(term));
  });

  protected readonly showAutocomplete = computed(
    () => !this.isInteractiveDisabled() && this.autocompleteMatch() !== null && this.ingredients().length > 0
  );

  protected readonly minusIcon = MinusIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly trashIcon = Trash2Icon;

  readonly #transloco = inject(TranslocoService);
  readonly #activeLang = toSignal(this.#transloco.langChanges$, {
    initialValue: this.#transloco.getActiveLang(),
  });
  readonly #hostEl = inject<ElementRef<HTMLElement>>(ElementRef);

  #lastRenderedValue = '';
  #lastIngredientsSignature = '';
  #lastCaretRange: Range | null = null;

  constructor() {
    super();

    afterRenderEffect(() => {
      void this.#activeLang();
      this.#syncMentionSurface();
    });
  }

  insertIngredient(ingredientId: string): void {
    if (this.isInteractiveDisabled()) return;
    const surface = this.editorSurface()?.nativeElement;
    const ing = this.ingredients().find(item => item.id === ingredientId);
    if (!surface || !ing) return;

    const match = this.autocompleteMatch();
    const savedRange =
      this.#lastCaretRange && surface.contains(this.#lastCaretRange.startContainer) ? this.#lastCaretRange : null;
    const targetRange = match?.range ?? savedRange;
    const span = createMentionSpan(ing, ing.id, null, this.#fallbackIngredientName());
    surface.focus();
    insertMentionSpanInDom(surface, span, targetRange);
    this.#captureCaretRange();
    this.autocompleteMatch.set(null);
    this.activePopover.set(null);
    this.#syncValueFromDom();
  }

  protected isInteractiveDisabled(): boolean {
    return this.disabled() || this.readonly();
  }

  protected onSurfaceInput(): void {
    if (this.isInteractiveDisabled()) return;
    this.#captureCaretRange();
    this.#syncValueFromDom();
    this.#refreshAutocomplete();
  }

  protected onSurfaceKeydown(event: KeyboardEvent): void {
    if (this.isInteractiveDisabled()) return;
    if (this.#handleAutocompleteKeydown(event)) return;

    if (event.key === 'Enter' || event.key === ' ') {
      const target = event.target;
      if (target instanceof HTMLElement && target.classList.contains('step-mention-token')) {
        event.preventDefault();
        this.#openPopoverForMention(target);
        return;
      }
    }

    if (event.key === 'Backspace') {
      const surface = this.editorSurface()?.nativeElement;
      if (!surface) return;
      const mentionBeforeCaret = findPreviousMentionOnBackspace(surface);
      if (mentionBeforeCaret) {
        event.preventDefault();
        mentionBeforeCaret.remove();
        this.activePopover.set(null);
        this.#syncValueFromDom();
      }
    }
  }

  protected onSurfaceKeyup(event: KeyboardEvent): void {
    this.#captureCaretRange();
    if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(event.key) && this.showAutocomplete()) {
      return;
    }
    this.#refreshAutocomplete();
  }

  protected onSurfaceClick(event: MouseEvent): void {
    const surface = this.editorSurface()?.nativeElement;
    const target = event.target;
    if (surface && target instanceof HTMLElement) {
      const mentionTarget = getMentionTokenTarget(surface, target);
      if (mentionTarget) {
        event.preventDefault();
        this.#openPopoverForMention(mentionTarget.element);
        return;
      }
    }
    this.#captureCaretRange();
    this.activePopover.set(null);
    this.#refreshAutocomplete();
  }

  protected onSurfaceFocus(): void {
    this.isFocused.set(true);
  }

  protected onSurfaceBlur(): void {
    this.#captureCaretRange();
    this.isFocused.set(false);
    this.touch.emit();
  }

  protected selectAutocompleteIngredient(ingredientId: string): void {
    this.insertIngredient(ingredientId);
  }

  protected adjustPopoverQuantity(deltaMultiplier: -1 | 1): void {
    const popover = this.activePopover();
    if (!popover) return;
    const current = popover.quantity ?? 0;
    const rounded = roundStepMentionQuantity(current + deltaMultiplier * popover.increment);
    this.updatePopoverQuantity(rounded > 0 ? rounded : null);
  }

  protected onPopoverQuantityInput(value: string | number | null): void {
    const trimmed = value === null ? '' : String(value).trim();
    if (!trimmed) {
      this.updatePopoverQuantity(null);
      return;
    }
    this.updatePopoverQuantity(parseMentionQuantity(trimmed));
  }

  protected updatePopoverQuantity(quantity: number | null): void {
    const popover = this.activePopover();
    const surface = this.editorSurface()?.nativeElement;
    if (!popover || !surface) return;

    const ing = this.ingredients().find(item => item.id === popover.ingredientId);
    const updated = updateMentionTokenQuantity(
      surface,
      popover.occurrenceIndex,
      ing,
      popover.ingredientId,
      quantity,
      this.#fallbackIngredientName()
    );
    if (!updated) return;

    this.activePopover.set({
      ...popover,
      quantity: quantity !== null && quantity > 0 ? Number(formatStepMentionQuantity(quantity)) : null,
    });
    this.#syncValueFromDom();
  }

  protected removeActiveMention(): void {
    const popover = this.activePopover();
    const surface = this.editorSurface()?.nativeElement;
    if (!popover || !surface) return;

    if (removeMentionTokenAt(surface, popover.occurrenceIndex)) {
      this.#syncValueFromDom();
    }
    this.activePopover.set(null);
  }

  protected closePopover(): void {
    this.activePopover.set(null);
  }

  protected onDocumentPointerDown(event: Event): void {
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (!this.#hostEl.nativeElement.contains(target)) {
      this.autocompleteMatch.set(null);
      this.activePopover.set(null);
    }
  }

  #captureCaretRange(): void {
    const surface = this.editorSurface()?.nativeElement;
    const selection = window.getSelection();
    if (!surface || !selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (surface.contains(range.startContainer)) {
      this.#lastCaretRange = range.cloneRange();
    }
  }

  #syncValueFromDom(): void {
    const surface = this.editorSurface()?.nativeElement;
    if (!surface) return;
    const serialized = serializeMentionDom(surface);
    this.#lastRenderedValue = serialized;
    this.onInput(serialized);
  }

  #refreshAutocomplete(): void {
    const surface = this.editorSurface()?.nativeElement;
    if (!surface || this.isInteractiveDisabled()) {
      this.autocompleteMatch.set(null);
      return;
    }
    const match = detectMentionQueryAtCaret(surface);
    this.autocompleteMatch.set(match);
    if (match) {
      this.activeSuggestionIndex.set(0);
    }
  }

  #openPopoverForMention(mentionEl: HTMLElement): void {
    if (this.isInteractiveDisabled()) return;
    const surface = this.editorSurface()?.nativeElement;
    const wrap = this.editorWrap()?.nativeElement;
    if (!surface || !wrap) return;

    const tokenTarget = getMentionTokenTarget(surface, mentionEl);
    if (!tokenTarget) return;

    const ing = this.ingredients().find(item => item.id === tokenTarget.ingredientId);
    const wrapRect = wrap.getBoundingClientRect();
    const mentionRect = mentionEl.getBoundingClientRect();
    const topPx = Math.max(0, mentionRect.bottom - wrapRect.top + 6);
    const leftPx = Math.max(0, Math.min(mentionRect.left - wrapRect.left, Math.max(0, wrapRect.width - 280)));

    this.autocompleteMatch.set(null);
    this.activePopover.set({
      occurrenceIndex: tokenTarget.occurrenceIndex,
      ingredientId: tokenTarget.ingredientId,
      name: ing?.name ?? this.#fallbackIngredientName(),
      unitLabel: ing ? (ing.unitLabel ?? ing.unit) : '',
      increment: ing ? getStepAmountIncrement(ing.unit) : 1,
      quantity: tokenTarget.quantity,
      topPx,
      leftPx,
    });
  }

  #fallbackIngredientName(): string {
    return this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK');
  }

  #handleAutocompleteKeydown(event: KeyboardEvent): boolean {
    if (!this.showAutocomplete()) return false;
    const options = this.filteredIngredients();

    if (event.key === 'Escape') {
      event.preventDefault();
      this.autocompleteMatch.set(null);
      return true;
    }

    if (options.length === 0) return false;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeSuggestionIndex.update(idx => (idx + 1) % options.length);
      return true;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeSuggestionIndex.update(idx => (idx - 1 + options.length) % options.length);
      return true;
    }

    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      const chosen = options[this.activeSuggestionIndex()] ?? options[0];
      if (chosen) this.selectAutocompleteIngredient(chosen.id);
      return true;
    }

    return false;
  }

  #ingredientSignature(ingredients: readonly StepMentionIngredientInput[]): string {
    return JSON.stringify(ingredients.map(ing => [ing.id, ing.name, ing.unitLabel ?? ing.unit]));
  }

  #syncMentionSurface(): void {
    const surface = this.editorSurface()?.nativeElement;
    if (!surface) return;

    const currentVal = this.value() ?? '';
    const currentIngredients = this.ingredients();
    const signature = this.#ingredientSignature(currentIngredients);
    if (currentVal === this.#lastRenderedValue && signature === this.#lastIngredientsSignature) return;

    const fallback = this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK');
    renderMentionDom(surface, currentVal, currentIngredients, fallback);
    this.#lastRenderedValue = currentVal;
    this.#lastIngredientsSignature = signature;
  }
}
