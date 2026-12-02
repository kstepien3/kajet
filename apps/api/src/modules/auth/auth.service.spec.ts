import { ConflictException, UnauthorizedException } from '@nestjs/common';

import { AppMode, HouseholdRole, Language, Prisma, UnitSystem } from '../../generated/prisma/client';
import { AuthService } from './auth.service';
import { hashPassword } from './utils/password.utils';

describe('AuthService', () => {
  const userId = '550e8400-e29b-41d4-a716-446655440001';
  const householdId = '550e8400-e29b-41d4-a716-446655440002';
  const now = new Date('2026-12-01T10:00:00.000Z');

  function makeUserRecord(overrides?: Partial<{ passwordHash: string | null }>) {
    return {
      id: userId,
      email: 'anna@example.com',
      passwordHash: overrides?.passwordHash ?? null,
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
    };
  }

  function setup() {
    const tx = {
      user: {
        create: vi.fn().mockResolvedValue({ id: userId }),
        update: vi.fn().mockResolvedValue(makeUserRecord()),
      },
      household: {
        create: vi.fn().mockResolvedValue({ id: householdId, name: "Anna Kowalska's Kitchen" }),
      },
      householdMember: {
        create: vi.fn().mockResolvedValue({ id: 'member-1' }),
      },
    };

    const prisma = {
      $transaction: vi.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
      user: {
        findUnique: vi.fn(),
      },
    };

    const tokenService = {
      signSessionToken: vi.fn().mockReturnValue('signed-jwt-token'),
      getSessionMaxAgeMs: vi.fn().mockReturnValue(604_800_000),
    };

    const service = new AuthService(prisma as never, tokenService as never);
    return { service, prisma, tx, tokenService };
  }

  it('should register a new member and atomically provision a 1-member owner household', async () => {
    const { service, tx, tokenService } = setup();

    const session = await service.register({
      email: 'anna@example.com',
      password: 'correct-horse-battery',
      displayName: 'Anna Kowalska',
      language: 'en',
      unitSystem: 'metric',
    });

    expect(tx.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'anna@example.com',
          displayName: 'Anna Kowalska',
          initials: 'AK',
          appMode: AppMode.simple,
        }),
      })
    );
    expect(tx.household.create).toHaveBeenCalledWith({
      data: { name: "Anna Kowalska's Kitchen" },
    });
    expect(tx.householdMember.create).toHaveBeenCalledWith({
      data: {
        householdId,
        userId,
        role: HouseholdRole.owner,
      },
    });
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: userId },
        data: { activeHouseholdId: householdId },
      })
    );
    expect(tokenService.signSessionToken).toHaveBeenCalledWith({ sub: userId, email: 'anna@example.com' });
    expect(session.accessToken).toBe('signed-jwt-token');
    expect(session.user.appMode).toBe('simple');
    expect(session.user.activeHousehold).toEqual({
      id: householdId,
      name: "Anna Kowalska's Kitchen",
      role: 'owner',
    });
    expect('passwordHash' in session.user).toBe(false);
  });

  it('should throw ConflictException when registering a duplicate email', async () => {
    const { service, prisma } = setup();
    prisma.$transaction.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '7.10.1',
      })
    );

    await expect(
      service.register({
        email: 'anna@example.com',
        password: 'correct-horse-battery',
        displayName: 'Anna Kowalska',
        language: 'en',
        unitSystem: 'metric',
      })
    ).rejects.toThrow(ConflictException);
  });

  it('should log in with valid credentials and reject invalid password or unknown email', async () => {
    const { service, prisma } = setup();
    const passwordHash = await hashPassword('correct-horse-battery');
    prisma.user.findUnique.mockResolvedValueOnce(makeUserRecord({ passwordHash }));

    const session = await service.login({
      email: 'anna@example.com',
      password: 'correct-horse-battery',
    });
    expect(session.accessToken).toBe('signed-jwt-token');
    expect(session.user.email).toBe('anna@example.com');

    prisma.user.findUnique.mockResolvedValueOnce(makeUserRecord({ passwordHash }));
    await expect(
      service.login({
        email: 'anna@example.com',
        password: 'wrong-password',
      })
    ).rejects.toThrow(UnauthorizedException);

    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.login({
        email: 'nobody@example.com',
        password: 'wrong-password',
      })
    ).rejects.toThrow(UnauthorizedException);
  });
});
