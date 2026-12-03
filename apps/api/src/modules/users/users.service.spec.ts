import { NotFoundException } from '@nestjs/common';

import { AppMode, HouseholdRole, Language, Prisma, UnitSystem } from '../../generated/prisma/client';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const userId = '550e8400-e29b-41d4-a716-446655440001';
  const householdId = '550e8400-e29b-41d4-a716-446655440002';
  const now = new Date('2026-12-01T10:00:00.000Z');

  function makeUserRecord(overrides?: Record<string, unknown>) {
    return {
      id: userId,
      email: 'anna@example.com',
      displayName: 'Anna Kowalska',
      initials: 'AK',
      language: Language.en,
      unitSystem: UnitSystem.metric,
      appMode: AppMode.simple,
      activeHouseholdId: householdId,
      dailyKcalGoal: null,
      dailyProteinGoal: null,
      dailyCarbsGoal: null,
      dailyFatGoal: null,
      createdAt: now,
      updatedAt: now,
      activeHousehold: {
        id: householdId,
        name: "Anna Kowalska's Kitchen",
        members: [{ role: HouseholdRole.owner }],
      },
      ...overrides,
    };
  }

  function setup() {
    const prisma = {
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
    };
    const service = new UsersService(prisma as never);
    return { service, prisma };
  }

  it('should return sanitized user profile with active household summary', async () => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(makeUserRecord());

    const profile = await service.getProfile(userId);

    expect(profile.id).toBe(userId);
    expect(profile.appMode).toBe('simple');
    expect(profile.activeHousehold).toEqual({
      id: householdId,
      name: "Anna Kowalska's Kitchen",
      role: 'owner',
    });
    expect('passwordHash' in profile).toBe(false);
  });

  it('should throw NotFoundException when user does not exist', async () => {
    const { service, prisma } = setup();
    prisma.user.findUnique.mockResolvedValueOnce(null);

    await expect(service.getProfile(userId)).rejects.toThrow(NotFoundException);
  });

  it('should update preferences including auto-derived initials, macro mode, language, unit system, and nullable goals', async () => {
    const { service, prisma } = setup();
    prisma.user.update.mockResolvedValueOnce(
      makeUserRecord({
        displayName: 'Maria Nowak',
        initials: 'MN',
        language: Language.pl,
        unitSystem: UnitSystem.imperial,
        appMode: AppMode.macro,
        dailyKcalGoal: 2000,
        dailyProteinGoal: 125,
        dailyCarbsGoal: null,
      })
    );

    const updated = await service.updatePreferences(userId, {
      displayName: 'Maria Nowak',
      language: 'pl',
      unitSystem: 'imperial',
      appMode: 'macro',
      dailyKcalGoal: 2000,
      dailyProteinGoal: 125,
      dailyCarbsGoal: null,
    });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: userId },
        data: {
          displayName: 'Maria Nowak',
          initials: 'MN',
          language: Language.pl,
          unitSystem: UnitSystem.imperial,
          appMode: AppMode.macro,
          dailyKcalGoal: 2000,
          dailyProteinGoal: 125,
          dailyCarbsGoal: null,
        },
      })
    );
    expect(updated.initials).toBe('MN');
    expect(updated.appMode).toBe('macro');
    expect(updated.language).toBe('pl');
    expect(updated.dailyKcalGoal).toBe(2000);
    expect(updated.dailyCarbsGoal).toBeNull();
  });

  it('should throw NotFoundException when updating a missing user (P2025)', async () => {
    const { service, prisma } = setup();
    prisma.user.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: '7.10.1',
      })
    );

    await expect(service.updatePreferences(userId, { appMode: 'macro' })).rejects.toThrow(NotFoundException);
  });
});
