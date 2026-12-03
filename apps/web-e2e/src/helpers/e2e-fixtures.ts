/* eslint-disable no-empty-pattern */
import { randomUUID } from 'node:crypto';

import { AuthSessionSchema, type RegisterInput, type UserProfile } from '@kajet/shared-contracts';
import { type APIRequestContext, request as playwrightRequest, test as base } from '@playwright/test';

import { closeE2EDbPool, deleteUsersByEmails } from './e2e-db';

export interface E2EMemberCredentials {
  email: string;
  password: string;
  displayName: string;
  initials: string;
  user: UserProfile;
}

interface E2ETestFixtures {
  trackEmail: (email: string) => void;
  seededMember: E2EMemberCredentials;
  signedInMember: E2EMemberCredentials;
}

interface E2EWorkerFixtures {
  e2eDbLifecycle: void;
}

function buildRegisterPayload(): RegisterInput {
  const uniqueId = randomUUID().slice(0, 8);
  return {
    email: `e2e-${uniqueId}@kajet.local`,
    password: 'Password123!',
    displayName: 'Anna Kowalska',
    initials: 'AK',
    language: 'en',
    unitSystem: 'metric',
  };
}

async function registerMemberViaApi(apiRequest: APIRequestContext): Promise<E2EMemberCredentials> {
  const payload = buildRegisterPayload();
  const response = await apiRequest.post('/api/auth/register', { data: payload });

  if (!response.ok()) {
    const body = await response.text();
    throw new Error(`Failed to register E2E member (${response.status()}): ${body}`);
  }

  const session = AuthSessionSchema.parse(await response.json());
  return {
    email: payload.email,
    password: payload.password,
    displayName: payload.displayName,
    initials: session.user.initials,
    user: session.user,
  };
}

export const test = base.extend<E2ETestFixtures, E2EWorkerFixtures>({
  e2eDbLifecycle: [
    async ({}, use): Promise<void> => {
      try {
        await use();
      } finally {
        await closeE2EDbPool();
      }
    },
    { scope: 'worker', auto: true },
  ],

  trackEmail: async ({}, use): Promise<void> => {
    const emails: string[] = [];
    try {
      await use(email => {
        emails.push(email);
      });
    } finally {
      await deleteUsersByEmails(emails);
    }
  },

  seededMember: async ({ baseURL, trackEmail }, use): Promise<void> => {
    const apiContext = await playwrightRequest.newContext({ baseURL });
    try {
      const member = await registerMemberViaApi(apiContext);
      trackEmail(member.email);
      await use(member);
    } finally {
      await apiContext.dispose();
    }
  },

  signedInMember: async ({ page, trackEmail }, use): Promise<void> => {
    const member = await registerMemberViaApi(page.request);
    trackEmail(member.email);
    await use(member);
  },
});

export { expect } from '@playwright/test';
