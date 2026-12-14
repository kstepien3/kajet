import {
  type AppMode as ContractAppMode,
  AppModeSchema,
  type HouseholdRole,
  HouseholdRoleSchema,
  type Language as ContractLanguage,
  LanguageSchema,
  type UnitSystem as ContractUnitSystem,
  UnitSystemSchema,
  type UserProfile,
} from '@kajet/shared-contracts';

import {
  AppMode,
  HouseholdRole as PrismaHouseholdRole,
  Language,
  Prisma,
  PrismaClient,
  UnitSystem,
} from '../../generated/prisma/client';

export const USER_PROFILE_SELECT = {
  id: true,
  email: true,
  displayName: true,
  language: true,
  unitSystem: true,
  appMode: true,
  activeHouseholdId: true,
  dailyKcalGoal: true,
  dailyProteinGoal: true,
  dailyCarbsGoal: true,
  dailyFatGoal: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export const HOUSEHOLD_SUMMARY_FIELDS = {
  id: true,
} as const;

export const MEMBER_ROLE_FIELDS = {
  role: true,
} as const;

export const CONTRACT_TO_LANGUAGE: Record<ContractLanguage, Language> = Language;

export const CONTRACT_TO_UNIT_SYSTEM: Record<ContractUnitSystem, UnitSystem> = UnitSystem;

export const CONTRACT_TO_APP_MODE: Record<ContractAppMode, AppMode> = AppMode;

export interface UserWithActiveHouseholdRecord {
  id: string;
  email: string;
  displayName: string;
  language: Language;
  unitSystem: UnitSystem;
  appMode: AppMode;
  activeHouseholdId: string | null;
  dailyKcalGoal: number | null;
  dailyProteinGoal: number | null;
  dailyCarbsGoal: number | null;
  dailyFatGoal: number | null;
  createdAt: Date;
  updatedAt: Date;
  activeHousehold: {
    id: string;
    members: { role: PrismaHouseholdRole }[];
  } | null;
}

const HOUSEHOLD_ROLE_MAP: Record<PrismaHouseholdRole, HouseholdRole> = HouseholdRoleSchema.enum;

const LANGUAGE_TO_CONTRACT: Record<Language, ContractLanguage> = LanguageSchema.enum;

const UNIT_SYSTEM_TO_CONTRACT: Record<UnitSystem, ContractUnitSystem> = UnitSystemSchema.enum;

const APP_MODE_TO_CONTRACT: Record<AppMode, ContractAppMode> = AppModeSchema.enum;

/** Maps a Prisma user + active household projection to a sanitized `UserProfile` DTO. */
export function mapUserToProfile(record: UserWithActiveHouseholdRecord): UserProfile {
  const membershipRole = record.activeHousehold?.members[0]?.role;

  return {
    id: record.id,
    email: record.email,
    displayName: record.displayName,
    language: LANGUAGE_TO_CONTRACT[record.language],
    unitSystem: UNIT_SYSTEM_TO_CONTRACT[record.unitSystem],
    appMode: APP_MODE_TO_CONTRACT[record.appMode],
    activeHouseholdId: record.activeHouseholdId,
    activeHousehold:
      record.activeHousehold && membershipRole
        ? {
            id: record.activeHousehold.id,
            role: HOUSEHOLD_ROLE_MAP[membershipRole],
          }
        : null,
    dailyKcalGoal: record.dailyKcalGoal,
    dailyProteinGoal: record.dailyProteinGoal,
    dailyCarbsGoal: record.dailyCarbsGoal,
    dailyFatGoal: record.dailyFatGoal,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

/** Fetches a sanitized `UserProfile` with active Household membership role by user ID. */
export async function findMemberProfileById(
  prisma: Pick<PrismaClient, 'user'>,
  userId: string
): Promise<UserProfile | null> {
  const userRecord = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      ...USER_PROFILE_SELECT,
      activeHousehold: {
        select: {
          ...HOUSEHOLD_SUMMARY_FIELDS,
          members: {
            where: { userId },
            select: MEMBER_ROLE_FIELDS,
            take: 1,
          },
        },
      },
    },
  });

  return userRecord ? mapUserToProfile(userRecord) : null;
}
