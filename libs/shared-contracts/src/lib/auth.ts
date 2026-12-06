import { z } from 'zod';

import { AppModeSchema, LanguageSchema, UnitSystemSchema } from './units';

export function deriveInitials(displayName: string, email = ''): string {
  const words = displayName.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const first = words[0]?.charAt(0) ?? '';
    const last = words.at(-1)?.charAt(0) ?? '';
    const combined = `${first}${last}`.toUpperCase().slice(0, 4);
    if (combined.length > 0) return combined;
  }

  const single = (words[0] ?? '').slice(0, 2).toUpperCase();
  if (single.length > 0) return single;

  return email.trim().slice(0, 2).toUpperCase() || 'M';
}

export const HouseholdRoleSchema = z.enum(['owner', 'member']);
export type HouseholdRole = z.infer<typeof HouseholdRoleSchema>;

export const HouseholdSummarySchema = z.object({
  id: z.string().uuid(),
  role: HouseholdRoleSchema,
});
export type HouseholdSummary = z.infer<typeof HouseholdSummarySchema>;

export const RegisterSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(80),
  language: LanguageSchema.default('en'),
  unitSystem: UnitSystemSchema.default('metric'),
});
export type RegisterInput = z.infer<typeof RegisterSchema>;

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const UserProfileSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  displayName: z.string().min(1).max(80),
  language: LanguageSchema,
  unitSystem: UnitSystemSchema,
  appMode: AppModeSchema,
  activeHouseholdId: z.string().uuid().nullable(),
  activeHousehold: HouseholdSummarySchema.nullable(),
  dailyKcalGoal: z.number().int().nonnegative().nullable(),
  dailyProteinGoal: z.number().nonnegative().nullable(),
  dailyCarbsGoal: z.number().nonnegative().nullable(),
  dailyFatGoal: z.number().nonnegative().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const AuthSessionSchema = z.object({
  user: UserProfileSchema,
  accessToken: z.string().min(1),
});
export type AuthSession = z.infer<typeof AuthSessionSchema>;

export const LogoutResponseSchema = z.object({
  message: z.string().min(1),
});
export type LogoutResponse = z.infer<typeof LogoutResponseSchema>;

/**
 * Canonical, i18n-free constraint schema for the user-preference fields shared
 * by the profile form (web) and the PATCH `/users/me` endpoint (API). Error
 * messages are intentionally absent: clients translate Zod issue codes (see
 * `withTranslatedSchema`), the schema stays language-agnostic.
 */
export const UserPreferencesFieldsSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  language: LanguageSchema,
  unitSystem: UnitSystemSchema,
  dailyKcalGoal: z.number().int().nonnegative().max(20000).nullable(),
  dailyProteinGoal: z.number().nonnegative().max(2000).nullable(),
  dailyCarbsGoal: z.number().nonnegative().max(2000).nullable(),
  dailyFatGoal: z.number().nonnegative().max(2000).nullable(),
});
export type UserPreferencesFields = z.infer<typeof UserPreferencesFieldsSchema>;

export const UpdateUserPreferencesSchema = UserPreferencesFieldsSchema.extend({
  appMode: AppModeSchema.optional(),
}).partial();
export type UpdateUserPreferencesInput = z.infer<typeof UpdateUserPreferencesSchema>;
