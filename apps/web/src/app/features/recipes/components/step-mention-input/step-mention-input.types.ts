export interface ActiveMentionPopover {
  readonly occurrenceIndex: number;
  readonly ingredientId: string;
  readonly name: string;
  readonly unitLabel: string;
  readonly increment: number;
  readonly quantity: number | null;
  readonly topPx: number;
  readonly leftPx: number;
}
