import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import {
  formatConvertedEatAmount,
  parseStepTextSegments,
  roundToHalfStep,
  scaleIngredientsForCookPortions,
} from '@kajet/nutrition-engine';
import { type EatUnit, EatUnitSchema, type Language, LanguageSchema } from '@kajet/shared-contracts';
import { EquipmentIcon, MacroPill, MealSlotBadges, RecipePhoto } from '@shared/components';
import { ZenAlert } from '@ui/alert';
import { ZenButton } from '@ui/button';
import { ZenDialogService } from '@ui/dialog';
import { ZenIcon } from '@ui/icon';
import {
  ArrowLeftIcon,
  ChefHatIcon,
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
import { AudioCueService, CookingPaths, CookingSessionStorageService, CookingSessionStore } from '@/features/cooking';

import { DeleteRecipeConfirmDialog } from '../../components/delete-recipe-confirm-dialog/delete-recipe-confirm-dialog';
import { RecipeAttributionCard } from '../../components/recipe-attribution-card/recipe-attribution-card';
import { RecipeTags } from '../../components/recipe-tags';
import { UNIT_LABEL_KEYS } from '../../models/recipe-editor.meta';
import { toScalableIngredients, toStepMentionIngredients, toStepTimerMinutes } from '../../models/recipe-step-mapper';
import { RecipesPaths } from '../../recipes.paths';
import { RecipeShareService } from '../../services/recipe-share.service';
import { RecipesApiService } from '../../services/recipes-api.service';
import { RecipesStore } from '../../store/recipes.store';
import type { OrderedStepView, ScaledIngredientView, UnitOption } from './recipe-detail.types';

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
  /**
   * True while the cooking session store holds an active session for this recipe (drives the
   * Resume pill). Derived live from the store — not a one-shot storage read — so the CTA flips
   * back to Start cooking the moment the session is discarded (e.g. the banner's ✕ confirm).
   */
  readonly hasActiveSession = computed(
    () => this.#cookingSession.hasActiveSession() && this.#cookingSession.recipe()?.id === this.recipe()?.id
  );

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
    return formatConvertedEatAmount(this.portions(), this.selectedUnit(), current.unitConversions, {
      portion: this.#transloco.translate('RECIPES.UNIT_PORTION'),
      piece: this.#transloco.translate('RECIPES.UNIT_PIECE'),
      g: this.#transloco.translate('RECIPES.UNIT_G'),
      ml: this.#transloco.translate('RECIPES.UNIT_ML'),
    });
  });

  protected readonly scaledIngredients = computed<readonly ScaledIngredientView[]>(() => {
    const current = this.recipe();
    if (!current) return [];
    void this.#activeLang();
    const fallbackName = this.#transloco.translate('RECIPES.INGREDIENT_FALLBACK');
    const scaled = scaleIngredientsForCookPortions(
      toScalableIngredients(current.ingredients, fallbackName),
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
    const mentionIngredients = toStepMentionIngredients(current.ingredients, key => this.#transloco.translate(key));

    return [...current.steps]
      .sort((a, b) => a.order - b.order)
      .map(step => ({
        ...step,
        timerMinutes: toStepTimerMinutes(step.timerSeconds),
        segments: parseStepTextSegments(step.stepText, mentionIngredients, scaleFactor, fallbackName),
      }));
  });

  protected readonly unitLabelKeys = UNIT_LABEL_KEYS;
  protected readonly arrowLeftIcon = ArrowLeftIcon;
  protected readonly chefHatIcon = ChefHatIcon;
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
  readonly #audioCue = inject(AudioCueService);
  readonly #cookingSession = inject(CookingSessionStore);
  readonly #sessionStorage = inject(CookingSessionStorageService);
  readonly #transloco = inject(TranslocoService);
  readonly #route = inject(ActivatedRoute);
  readonly #router = inject(Router);
  readonly #destroyRef = inject(DestroyRef);
  readonly #activeLang = toSignal(this.#transloco.langChanges$, { initialValue: this.#transloco.getActiveLang() });
  #initializedRecipeId: string | null = null;

  constructor() {
    this.#watchRouteParam();
    this.#watchRecipeInit();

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

  startCooking(): void {
    const current = this.recipe();
    if (!current) return;
    // Unlock the timer chime inside this user gesture (browser autoplay policy).
    this.#audioCue.unlock();
    void this.#router.navigate([`/${CookingPaths.ROOT}`, current.id], {
      state: {
        cookPortions: this.portions(),
        returnTo: `/${RecipesPaths.ROOT}/${current.id}`,
      },
    });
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

  #watchRouteParam(): void {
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
  }

  #watchRecipeInit(): void {
    effect(() => {
      const current = this.recipe();
      if (current && current.id !== this.#initializedRecipeId) {
        this.#initializedRecipeId = current.id;
        untracked(() => {
          this.portions.set(roundToHalfStep(current.baseServings));
          this.selectedUnit.set('portion');

          // A persisted session for this recipe pre-fills Cook Portions; the Resume pill itself
          // derives live from the cooking session store (see `hasActiveSession`), so it also
          // flips back when the session is discarded elsewhere.
          const stored = this.#sessionStorage.read();
          if (stored?.activeRecipeId === current.id) {
            this.portions.set(roundToHalfStep(stored.cookPortions));
          }
        });
      }
    });
  }
}
