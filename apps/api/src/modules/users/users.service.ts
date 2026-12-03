import { PrismaService } from '@core/index';
import { deriveInitials, type UpdateUserPreferencesInput, type UserProfile } from '@kajet/shared-contracts';
import { Injectable, NotFoundException } from '@nestjs/common';

import { Prisma } from '../../generated/prisma/client';
import {
  CONTRACT_TO_APP_MODE,
  CONTRACT_TO_LANGUAGE,
  CONTRACT_TO_UNIT_SYSTEM,
  findMemberProfileById,
  HOUSEHOLD_SUMMARY_FIELDS,
  mapUserToProfile,
  MEMBER_ROLE_FIELDS,
  USER_PROFILE_SELECT,
} from './user-profile.mapper';

@Injectable()
export class UsersService {
  readonly #prisma: PrismaService;

  constructor(prisma: PrismaService) {
    this.#prisma = prisma;
  }

  async getProfile(userId: string): Promise<UserProfile> {
    const profile = await findMemberProfileById(this.#prisma, userId);
    if (!profile) {
      throw new NotFoundException('Member not found');
    }
    return profile;
  }

  async updatePreferences(userId: string, input: UpdateUserPreferencesInput): Promise<UserProfile> {
    const data: Prisma.UserUpdateInput = {
      ...(input.displayName !== undefined
        ? {
            displayName: input.displayName,
            initials: deriveInitials(input.displayName),
          }
        : {}),
      ...(input.language !== undefined ? { language: CONTRACT_TO_LANGUAGE[input.language] } : {}),
      ...(input.unitSystem !== undefined ? { unitSystem: CONTRACT_TO_UNIT_SYSTEM[input.unitSystem] } : {}),
      ...(input.appMode !== undefined ? { appMode: CONTRACT_TO_APP_MODE[input.appMode] } : {}),
      ...(input.dailyKcalGoal !== undefined ? { dailyKcalGoal: input.dailyKcalGoal } : {}),
      ...(input.dailyProteinGoal !== undefined ? { dailyProteinGoal: input.dailyProteinGoal } : {}),
      ...(input.dailyCarbsGoal !== undefined ? { dailyCarbsGoal: input.dailyCarbsGoal } : {}),
      ...(input.dailyFatGoal !== undefined ? { dailyFatGoal: input.dailyFatGoal } : {}),
    };

    try {
      const updated = await this.#prisma.user.update({
        where: { id: userId },
        data,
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

      return mapUserToProfile(updated);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Member not found');
      }
      throw error;
    }
  }
}
