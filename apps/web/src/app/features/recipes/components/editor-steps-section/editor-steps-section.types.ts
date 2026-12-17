export interface EarlierStepOption {
  readonly id: string;
  readonly label: string;
}

export interface StepViewModel {
  readonly earlierOptions: readonly EarlierStepOption[];
  readonly ingredientSelectedMap: Partial<Record<string, boolean>>;
}
