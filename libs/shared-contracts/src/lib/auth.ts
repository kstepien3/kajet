import { z } from 'zod';

import { AppModeSchema, LanguageSchema, UnitSystemSchema } from './units';

export const HouseholdRoleSchema = z.enum(['owner', 'member']);
export type HouseholdRole = z.infer<typeof HouseholdRoleSchema>;

export const HouseholdSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  role: HouseholdRoleSchema,
});
export type HouseholdSummary = z.infer<typeof HouseholdSummarySchema>;

export const RegisterSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(80),
  initials: z.string().trim().min(1).max(4).optional(),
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
  initials: z.string().min(1).max(4),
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

export const UpdateUserPreferencesSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  initials: z.string().trim().min(1).max(4).optional(),
  language: LanguageSchema.optional(),
  unitSystem: UnitSystemSchema.optional(),
  appMode: AppModeSchema.optional(),
  dailyKcalGoal: z.number().int().nonnegative().max(20000).nullable().optional(),
  dailyProteinGoal: z.number().nonnegative().max(2000).nullable().optional(),
  dailyCarbsGoal: z.number().nonnegative().max(2000).nullable().optional(),
  dailyFatGoal: z.number().nonnegative().max(2000).nullable().optional(),
});
export type UpdateUserPreferencesInput = z.infer<typeof UpdateUserPreferencesSchema>;
