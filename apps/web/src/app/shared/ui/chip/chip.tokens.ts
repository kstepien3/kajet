import type { Signal } from '@angular/core';
import { InjectionToken } from '@angular/core';

export type ChipPrimitive = string | number;
export type ChipColor = 'primary' | 'success' | 'neutral';
export type ChipSize = 'xs' | 'sm' | 'md';
export type ChipVariant = 'subtle' | 'outline' | 'ghost' | 'filled' | 'solid';
export type ChipGroupValue = ChipPrimitive | readonly ChipPrimitive[] | null;

export interface ChipOption<T extends ChipPrimitive = ChipPrimitive> {
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface ZenChipGroupContext {
  readonly selectionMode: Signal<'single' | 'multiple'>;
  readonly size: Signal<ChipSize>;
  readonly variant: Signal<ChipVariant>;
  readonly color: Signal<ChipColor>;
  readonly disabled: Signal<boolean>;
  isOptionSelected(val: ChipPrimitive | undefined): boolean;
  selectOption(val: ChipPrimitive): void;
}

export const ZEN_CHIP_GROUP = new InjectionToken<ZenChipGroupContext>('ZEN_CHIP_GROUP');
