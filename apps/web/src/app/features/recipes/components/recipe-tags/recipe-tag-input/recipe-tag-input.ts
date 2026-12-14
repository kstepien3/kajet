import { Component, computed, inject, input, model, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ZenButton } from '@ui/button';
import { ZenChip } from '@ui/chip';
import { ZenFormControl } from '@ui/form-control';
import { ZenHint } from '@ui/hint';
import { ZenIcon } from '@ui/icon';
import { PlusIcon, XIcon } from '@ui/icon/icons';
import { ZenInput } from '@ui/input';
import { ZenLabel } from '@ui/label';

import { normalizeRecipeTag, SUGGESTED_TAG_KEYS } from '../../../models/recipe-editor.meta';

@Component({
  selector: 'app-recipe-tag-input',
  imports: [TranslocoPipe, ZenButton, ZenChip, ZenHint, ZenIcon, ZenInput, ZenLabel],
  templateUrl: './recipe-tag-input.html',
  styleUrl: './recipe-tag-input.scss',
})
export class RecipeTagInput extends ZenFormControl<readonly string[]> {
  readonly value = model<readonly string[]>([]);
  readonly maxTags = input<number>(20);
  readonly suggestedTagKeys = input<readonly string[]>(SUGGESTED_TAG_KEYS);

  protected readonly tagDraft = signal<string>('');
  protected readonly tagInput = viewChild(ZenInput);
  protected readonly plusIcon = PlusIcon;
  protected readonly xIcon = XIcon;
  protected readonly labelId = computed(() => `${this.id()}-label`);
  protected readonly isInteractiveDisabled = computed(() => this.disabled() || this.readonly());

  protected readonly unselectedSuggestedTags = computed<readonly string[]>(() => {
    void this.#activeLang();
    return this.suggestedTagKeys()
      .map(key => this.#transloco.translate(key).trim())
      .filter(label => label.length > 0 && !this.#hasTag(label));
  });

  readonly #transloco = inject(TranslocoService);
  readonly #activeLang = toSignal(this.#transloco.langChanges$, {
    initialValue: this.#transloco.getActiveLang(),
  });

  override focus(options?: FocusOptions): void {
    this.tagInput()?.inputElement()?.nativeElement.focus(options);
  }

  protected onTagDraftInput(value: string | number | null): void {
    this.tagDraft.set(value === null ? '' : String(value));
  }

  protected onTagKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ',') return;
    event.preventDefault();
    this.addTagFromDraft();
  }

  protected addTagFromDraft(): void {
    if (this.isInteractiveDisabled()) return;
    const normalized = normalizeRecipeTag(this.tagDraft());
    if (!normalized) return;
    this.#addTagValue(normalized);
    this.tagDraft.set('');
  }

  protected addSuggestedTag(label: string): void {
    if (this.isInteractiveDisabled()) return;
    const normalized = normalizeRecipeTag(label);
    if (!normalized) return;
    this.#addTagValue(normalized);
  }

  protected removeTag(tag: string): void {
    if (this.isInteractiveDisabled()) return;
    const lower = tag.toLowerCase();
    this.touch.emit();
    this.onInput(this.value().filter(item => item.toLowerCase() !== lower));
  }

  #hasTag(tag: string): boolean {
    const lower = tag.toLowerCase();
    return this.value().some(item => item.toLowerCase() === lower);
  }

  #addTagValue(tag: string): void {
    const current = this.value();
    if (current.length >= this.maxTags()) return;
    const lower = tag.toLowerCase();
    if (current.some(item => item.toLowerCase() === lower)) return;
    this.touch.emit();
    this.onInput([...current, tag]);
  }
}
