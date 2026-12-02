import { PrismaService } from '@core/index';
import type { AuthSession, LoginInput, RegisterInput, UserProfile } from '@kajet/shared-contracts';
import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';

import { AppMode, HouseholdRole, Prisma } from '../../generated/prisma/client';
import {
  CONTRACT_TO_LANGUAGE,
  CONTRACT_TO_UNIT_SYSTEM,
  findMemberProfileById,
  HOUSEHOLD_SUMMARY_FIELDS,
  mapUserToProfile,
  MEMBER_ROLE_FIELDS,
  USER_PROFILE_SELECT,
} from '../users/user-profile.mapper';
import { TokenService } from './token.service';
import { hashPassword, verifyPasswordConstantTime } from './utils/password.utils';

function deriveInitials(displayName: string, email: string): string {
  const words = displayName.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const first = words[0]?.charAt(0) ?? '';
    const last = words.at(-1)?.charAt(0) ?? '';
    const combined = `${first}${last}`.toUpperCase().slice(0, 4);
    if (combined.length > 0) {
      return combined;
    }
  }

  const single = (words[0] ?? '').slice(0, 2).toUpperCase();
  if (single.length > 0) {
    return single;
  }

  return email.slice(0, 2).toUpperCase() || 'M';
}

function buildDefaultHouseholdName(displayName: string): string {
  const base = `${displayName.trim()}'s Kitchen`;
  return base.slice(0, 120);
}

@Injectable()
export class AuthService {
  readonly #prisma: PrismaService;
  readonly #tokenService: TokenService;

  constructor(prisma: PrismaService, tokenService: TokenService) {
    this.#prisma = prisma;
    this.#tokenService = tokenService;
  }

  async register(input: RegisterInput): Promise<AuthSession> {
    const passwordHash = await hashPassword(input.password);
    const trimmedInitials = input.initials?.trim();
    const initials = (
      trimmedInitials && trimmedInitials.length > 0 ? trimmedInitials : deriveInitials(input.displayName, input.email)
    ).slice(0, 4);

    try {
      const userRecord = await this.#prisma.$transaction(async tx => {
        const created = await tx.user.create({
          data: {
            email: input.email,
            passwordHash,
            displayName: input.displayName,
            initials,
            language: CONTRACT_TO_LANGUAGE[input.language],
            unitSystem: CONTRACT_TO_UNIT_SYSTEM[input.unitSystem],
            appMode: AppMode.simple,
          },
          select: { id: true },
        });

        const household = await tx.household.create({
          data: {
            name: buildDefaultHouseholdName(input.displayName),
          },
        });

        await tx.householdMember.create({
          data: {
            householdId: household.id,
            userId: created.id,
            role: HouseholdRole.owner,
          },
        });

        return tx.user.update({
          where: { id: created.id },
          data: { activeHouseholdId: household.id },
          select: {
            ...USER_PROFILE_SELECT,
            activeHousehold: {
              select: {
                ...HOUSEHOLD_SUMMARY_FIELDS,
                members: {
                  where: { userId: created.id },
                  select: MEMBER_ROLE_FIELDS,
                  take: 1,
                },
              },
            },
          },
        });
      });

      const user = mapUserToProfile(userRecord);
      const accessToken = this.#tokenService.signSessionToken({ sub: user.id, email: user.email });
      return { user, accessToken };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email address is already registered');
      }
      throw error;
    }
  }

  async login(input: LoginInput): Promise<AuthSession> {
    const userRecord = await this.#prisma.user.findUnique({
      where: { email: input.email },
      select: {
        ...USER_PROFILE_SELECT,
        passwordHash: true,
        activeHousehold: {
          select: {
            ...HOUSEHOLD_SUMMARY_FIELDS,
            members: {
              where: { user: { email: input.email } },
              select: MEMBER_ROLE_FIELDS,
              take: 1,
            },
          },
        },
      },
    });

    const isValid = await verifyPasswordConstantTime(input.password, userRecord?.passwordHash ?? null);
    if (!userRecord || !isValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const user = mapUserToProfile(userRecord);
    const accessToken = this.#tokenService.signSessionToken({ sub: user.id, email: user.email });
    return { user, accessToken };
  }

  async getSessionUser(userId: string): Promise<UserProfile> {
    const profile = await findMemberProfileById(this.#prisma, userId);
    if (!profile) {
      throw new UnauthorizedException('Authenticated Member not found');
    }
    return profile;
  }
}
