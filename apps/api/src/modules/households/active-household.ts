import { NotFoundException } from '@nestjs/common';

import type { PrismaService } from '@core/index';

/** Resolves the caller's active Household id for scoping shared kitchen state, or null when unset. */
export async function resolveActiveHouseholdId(
  prisma: Pick<PrismaService, 'user'>,
  userId: string
): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { activeHouseholdId: true },
  });
  return user?.activeHouseholdId ?? null;
}

/** Like `resolveActiveHouseholdId`, but 404s when the caller has no active Household, for household-only endpoints. */
export async function requireActiveHouseholdId(prisma: Pick<PrismaService, 'user'>, userId: string): Promise<string> {
  const householdId = await resolveActiveHouseholdId(prisma, userId);
  if (!householdId) throw new NotFoundException('Household not found');
  return householdId;
}
