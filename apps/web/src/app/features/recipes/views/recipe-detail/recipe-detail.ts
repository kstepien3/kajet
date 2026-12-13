import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import {
  formatConvertedEatAmount,
  parseStepInstructionSegments,
  roundToHalfStep,
  scaleIngredientsForCookPortions,
  type StepInstructionSegment,
  type StepMentionIngredientInput,
} from '@kajet/nutrition-engine';
import {
  type EatUnit,
  EatUnitSchema,
  type Language,
  LanguageSchema,
  type RecipeIngredient,
  type RecipeMicroStep,
} from '@kajet/shared-contracts';
import { EquipmentIcon, MacroPill, MealSlotBadges, RecipePhoto } from '@shared/components';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenDialogService } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import {
  ArrowLeftIcon,
  ClockIcon,
  DownloadIcon,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  StickyNoteIcon,
  Trash2Icon,
} from '@ui/icon/icons';
import { ZenSelect } from '@ui/select';
import { ZenToastService } from '@ui/toast';
import { firstValueFrom, map } from 'rxjs';

import { AuthStore } from '@/core/auth';

import { DeleteRecipeConfirmDialog } from '../../components/delete-recipe-confirm-dialog/delete-recipe-confirm-dialog';
import { RecipeAttributionCard } from '../../components/recipe-attribution-card/recipe-attribution-card';
import { RecipeTags } from '../../components/recipe-tags';
import { UNIT_LABEL_KEYS } from '../../models/recipe-editor.meta';
import { RecipeShareService } from '../../services/recipe-share.service';
import { RecipesApiService } from '../../services/recipes-api.service';
import { RecipesStore } from '../../store/recipes.store';

interface ScaledIngredientView {
  readonly id: string;
  readonly name: string;
  readonly quantity: number;
  readonly unit: RecipeIngredient['unit'];
  readonly isStaple: boolean;
  readonly optional: boolean;
  readonly notes?: string;
}

interface OrderedStepView extends RecipeMicroStep {
  readonly timerMinutes: number | null;
  readonly segments: readonly StepInstructionSegment[];
}

interface UnitOption {
  readonly id: EatUnit;
  readonly labelKey: string;
}

@Component({
  selector: 'app-recipe-detail',
  imports: [
    RouterLink,
    TranslocoPipe,
    ZenAlert,
    ZenButton,
    ZenIcon,
    ZenSelect,
    RecipePhoto,
    MacroPill,
    EquipmentIcon,
    MealSlotBadges,
    RecipeAttributionCard,
    RecipeTags,
  ],
  templateUrl: './recipe-detail.html',
  styleUrl: './recipe-detail.scss',
})
export default class RecipeDetailView {
  readonly store = inject(RecipesStore);
  readonly isMacroMode = computed(() => this.#authStore.isMacroMode());
  readonly recipe = computed(() => this.store.selectedRecipe());
  readonly portions = signal<number>(1);
  readonly selectedUnit = signal<EatUnit>('portion');
  readonly isExportingPdf = signal<boolean>(false);

  protected readonly availableUnits = computed<readonly UnitOption[]>(() => {
    const current = this.recipe();
    if (!current) return [];
    const conv = current.unitConversions;
    const options: UnitOption[] = [{ id: 'portion', labelKey: marker('RECIPES.UNIT_PORTION') }];

    const hasPieces =
      (conv.piecesPerPortion !== undefined && conv.piecesPerPortion > 0) ||
      (conv.gramsPerPiece !== undefined &&
        conv.gramsPerPiece > 0 &&
        conv.gramsPerPortion !== undefined &&
        conv.gramsPerPortion > 0);
    if (hasPieces) options.push({ id: 'piece', labelKey: marker('RECIPES.UNIT_PIECE') });
    if (conv.gramsPerPortion !== undefined && conv.gramsPerPortion > 0) {
      options.push({ id: 'g', labelKey: marker('RECIPES.UNIT_G') });
    }
    if (conv.mlPerPortion !== undefined && conv.mlPerPortion > 0) {
      options.push({ id: 'ml', labelKey: marker('RECIPES.UNIT_ML') });
    }
    return options;
  });

  protected readonly formattedYield = computed(() => {
    const current = this.recipe();
    if (!current) return '';
    void this.#activeLang();
    const raw = formatConvertedEatAmount(this.portions(), this.selectedUnit(), current.unitConversions);
    if (raw.endsWith(' pcs')) {
      return `${raw.slice(0, -4)} ${this.#transloco.translate('RECIPES.UNIT_PIECE')}`;
    }
    return raw;
  });

  protected readonly scaledIngredients = computed<readonly ScaledIngredientView[]>(() => {
    const current = this.recipe();
    if (!current) return [];
    void this.#activeLang();
    const fallbackName = this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK');
    const scaled = scaleIngredientsForCookPortions(
      current.ingredients.map(ing => ({
        id: ing.id,
        productId: ing.productId,
        name: ing.customName ?? ing.productId ?? fallbackName,
        quantity: ing.quantity,
        unit: ing.unit,
        aisle: ing.aisle,
        optional: ing.optional,
      })),
      current.baseServings,
      this.portions()
    );

    const byId = new Map(current.ingredients.map(ing => [ing.id, ing]));
    return scaled.map(item => {
      const original = byId.get(item.id);
      return {
        id: item.id,
        name: item.name,
        quantity: item.scaledQuantity,
        unit: item.unit,
        isStaple: original?.isStaple ?? false,
        optional: original?.optional ?? false,
        notes: original?.notes,
      };
    });
  });

  protected readonly orderedSteps = computed<readonly OrderedStepView[]>(() => {
    const current = this.recipe();
    if (!current) return [];
    void this.#activeLang();
    const fallbackName = this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK');
    const scaleFactor = current.baseServings > 0 ? this.portions() / current.baseServings : 1;
    const mentionIngredients: StepMentionIngredientInput[] = current.ingredients.map(ing => ({
      id: ing.id,
      name: ing.customName ?? ing.productId ?? fallbackName,
      unit: ing.unit,
      unitLabel: this.#transloco.translate(UNIT_LABEL_KEYS[ing.unit]),
    }));

    return [...current.steps]
      .sort((a, b) => a.order - b.order)
      .map(step => ({
        ...step,
        timerMinutes: step.timerSeconds !== undefined ? Math.max(1, Math.round(step.timerSeconds / 60)) : null,
        segments: parseStepInstructionSegments(step.instruction, mentionIngredients, scaleFactor, fallbackName),
      }));
  });

  protected readonly arrowLeftIcon = ArrowLeftIcon;
  protected readonly clockIcon = ClockIcon;
  protected readonly downloadIcon = DownloadIcon;
  protected readonly minusIcon = MinusIcon;
  protected readonly pencilIcon = PencilIcon;
  protected readonly plusIcon = PlusIcon;
  protected readonly stickyNoteIcon = StickyNoteIcon;
  protected readonly trashIcon = Trash2Icon;

  readonly #authStore = inject(AuthStore);
  readonly #recipesApi = inject(RecipesApiService);
  readonly #shareService = inject(RecipeShareService);
  readonly #dialog = inject(ZenDialogService);
  readonly #toast = inject(ZenToastService);
  readonly #transloco = inject(TranslocoService);
  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #destroyRef = inject(DestroyRef);
  readonly #activeLang = toSignal(this.#transloco.langChanges$, { initialValue: this.#transloco.getActiveLang() });
  #initializedRecipeId: string | null = null;

  constructor() {
    this.#route.paramMap
      .pipe(
        map(params => params.get('id')),
        takeUntilDestroyed(this.#destroyRef)
      )
      .subscribe(id => {
        if (id) {
          this.store.loadRecipeById(id);
        } else {
          this.store.clearSelectedRecipe();
        }
      });

    effect(() => {
      const current = this.recipe();
      if (current && current.id !== this.#initializedRecipeId) {
        this.#initializedRecipeId = current.id;
        untracked(() => {
          this.portions.set(roundToHalfStep(current.baseServings));
          this.selectedUnit.set('portion');
        });
      }
    });

    this.#destroyRef.onDestroy(() => {
      this.store.clearSelectedRecipe();
    });
  }

  decreasePortions(): void {
    this.portions.update(value => Math.max(0.5, roundToHalfStep(value - 0.5)));
  }

  increasePortions(): void {
    this.portions.update(value => roundToHalfStep(value + 0.5));
  }

  onUnitChange(value: string | number): void {
    const parsed = EatUnitSchema.safeParse(String(value));
    if (parsed.success) {
      this.selectedUnit.set(parsed.data);
    }
  }

  selectTag(tag: string): void {
    this.store.setTagFilter(tag);
    void this.#router.navigate(['/recipes']);
  }

  editRecipe(): void {
    const current = this.recipe();
    if (!current) return;
    void this.#router.navigate(['/recipes', current.id, 'edit']);
  }

  async copySourceUrl(url: string): Promise<void> {
    const copied = await this.#shareService.copyText(url);
    if (copied) {
      this.#toast.success(this.#transloco.translate('RECIPES.COPY_LINK_SUCCESS'));
    } else {
      this.#toast.error(this.#transloco.translate('RECIPES.COPY_LINK_FAILED'));
    }
  }

  async shareSourceUrl(title: string, url: string): Promise<void> {
    const result = await this.#shareService.shareSourceUrl(title, url);
    if (result === 'copied') {
      this.#toast.success(this.#transloco.translate('RECIPES.COPY_LINK_SUCCESS'));
    } else if (result === 'failed') {
      this.#toast.error(this.#transloco.translate('RECIPES.COPY_LINK_FAILED'));
    }
  }

  async downloadOrSharePdf(): Promise<void> {
    const current = this.recipe();
    if (!current || this.isExportingPdf()) return;

    this.isExportingPdf.set(true);
    try {
      const parsedLang = LanguageSchema.safeParse(this.#transloco.getActiveLang());
      const lang: Language = parsedLang.success ? parsedLang.data : 'en';
      const response = await firstValueFrom(
        this.#recipesApi.downloadPdf(current.id, {
          portions: this.portions(),
          unit: this.selectedUnit(),
          lang,
        })
      );
      await this.#shareService.shareOrDownloadPdf(response, current);
    } catch {
      this.#toast.error(this.#transloco.translate('ERRORS.RECIPE_PDF_FAILED'));
    } finally {
      this.isExportingPdf.set(false);
    }
  }

  async confirmDelete(): Promise<void> {
    const current = this.recipe();
    if (!current || this.store.isDeleting()) return;

    const dialogRef = this.#dialog.open<DeleteRecipeConfirmDialog, { title: string }, boolean>(
      DeleteRecipeConfirmDialog,
      {
        header: this.#transloco.translate('RECIPES.DELETE_CONFIRM_TITLE'),
        closeLabel: this.#transloco.translate('COMMON.CLOSE'),
        size: 'sm',
        data: { title: current.title },
      }
    );

    const confirmed = await dialogRef.closed;
    if (!confirmed) return;

    this.store.deleteRecipe({
      id: current.id,
      onSuccess: () => {
        this.#toast.success(this.#transloco.translate('RECIPES.DELETE_SUCCESS'));
        void this.#router.navigate(['/recipes']);
      },
      onError: () => {
        this.#toast.error(this.#transloco.translate('ERRORS.RECIPE_DELETE_FAILED'));
      },
    });
  }
}
