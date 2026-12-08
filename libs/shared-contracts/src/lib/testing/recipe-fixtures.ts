import { z } from 'zod';

import { CreateRecipeSchema } from '../recipe';

export type CreateRecipePayload = z.input<typeof CreateRecipeSchema>;

/**
 * Neutral minimal valid recipe-create payload for specs. Defaults satisfy
 * `CreateRecipeSchema` (imported recipes stay private, unique step ids,
 * dependencies reference lower-order steps, step ingredient references exist)
 * so specs override only the fields they actually care about.
 */
export function makeCreateRecipePayload(overrides?: Partial<CreateRecipePayload>): CreateRecipePayload {
  return {
    title: 'Simple Toast',
    sourceType: 'original',
    isPublic: false,
    activeTimeMinutes: 5,
    totalTimeMinutes: 5,
    baseServings: 2,
    ingredients: [
      {
        id: 'ing-1',
        customName: 'Bread',
        quantity: 2,
        unit: 'pcs',
        aisle: 'bakery',
      },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        instruction: 'Toast the bread.',
        ingredientIds: ['ing-1'],
      },
    ],
    ...overrides,
  };
}
