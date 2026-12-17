import { type CreateRecipeInput } from '@kajet/shared-contracts';

/**
 * Minimal two-step recipe for the Kitchen UX polish surface tests: a 6-minute background timer
 * (step-1, "Simmer sauce") + a free Serve step (step-2).
 */
export function timerRecipePayload(title: string): CreateRecipeInput {
  return {
    title,
    sourceType: 'original',
    isPublic: false,
    defaultSlots: ['breakfast'],
    activeTimeMinutes: 5,
    totalTimeMinutes: 15,
    baseServings: 2,
    tags: [],
    equipment: [],
    unitConversions: {},
    ingredients: [
      {
        id: 'ing-1',
        customName: 'Chopped tomatoes',
        quantity: 400,
        unit: 'g',
        aisle: 'produce',
        optional: false,
        isStaple: false,
      },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Simmer sauce',
        stepText: 'Simmer the sauce until thick.',
        timerSeconds: 360,
        isBackground: true,
        ingredientIds: ['ing-1'],
      },
      {
        id: 'step-2',
        order: 1,
        label: 'Serve',
        stepText: 'Serve hot with crusty bread.',
        isBackground: false,
        ingredientIds: [],
      },
    ],
  };
}

/**
 * The Step Dependency matrix recipe: step-1 carries a 6-minute background timer, step-2 and
 * step-3 depend on step-1 (`dependsOnStepId`), and step-4 is free. Every dependency spec test
 * creates its own instance via the API — the same hybrid backend strategy as the other web-e2e
 * specs.
 */
export function dependencyRecipePayload(title: string): CreateRecipeInput {
  return {
    title,
    sourceType: 'original',
    isPublic: false,
    defaultSlots: ['breakfast'],
    activeTimeMinutes: 5,
    totalTimeMinutes: 15,
    baseServings: 2,
    tags: [],
    equipment: [],
    unitConversions: {},
    ingredients: [
      {
        id: 'ing-1',
        customName: 'Chopped tomatoes',
        quantity: 400,
        unit: 'g',
        aisle: 'produce',
        optional: false,
        isStaple: false,
      },
    ],
    steps: [
      {
        id: 'step-1',
        order: 0,
        label: 'Simmer sauce',
        stepText: 'Simmer the sauce until thick.',
        timerSeconds: 360,
        isBackground: true,
        ingredientIds: ['ing-1'],
      },
      {
        id: 'step-2',
        order: 1,
        label: 'Prep toppings',
        stepText: 'Slice the fresh herbs.',
        isBackground: false,
        dependsOnStepId: 'step-1',
        ingredientIds: [],
      },
      {
        id: 'step-3',
        order: 2,
        label: 'Combine',
        stepText: 'Combine everything in the pan.',
        isBackground: false,
        dependsOnStepId: 'step-1',
        ingredientIds: [],
      },
      {
        id: 'step-4',
        order: 3,
        label: 'Serve',
        stepText: 'Serve hot with crusty bread.',
        isBackground: false,
        ingredientIds: [],
      },
    ],
  };
}
