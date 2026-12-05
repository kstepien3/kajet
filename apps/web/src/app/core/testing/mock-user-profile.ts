import type { UserProfile } from '@kajet/shared-contracts';

export function createMockUserProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'tytus@kajet.local',
    displayName: 'Tytus Bomba',
    language: 'en',
    unitSystem: 'metric',
    appMode: 'simple',
    activeHouseholdId: '22222222-2222-4222-8222-222222222222',
    activeHousehold: {
      id: '22222222-2222-4222-8222-222222222222',
      name: "Tytus Bomba's Kitchen",
      role: 'owner',
    },
    dailyKcalGoal: null,
    dailyProteinGoal: null,
    dailyCarbsGoal: null,
    dailyFatGoal: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}
