import { LoginSchema, RegisterSchema, UpdateUserPreferencesSchema, type UserProfile } from '@kajet/shared-contracts';
import type { Page, Route } from '@playwright/test';

export interface MockApiSession {
  user: UserProfile | null;
}

function buildRegisteredUser(rawBody: string): UserProfile {
  const payload = RegisterSchema.parse(JSON.parse(rawBody || '{}'));
  const now = new Date().toISOString();
  const initials =
    payload.initials?.trim() ??
    (payload.displayName
      .trim()
      .split(/\s+/)
      .map(part => part.charAt(0).toUpperCase())
      .join('')
      .slice(0, 4) ||
      'M');

  return {
    id: '11111111-1111-4111-8111-111111111111',
    email: payload.email,
    displayName: payload.displayName,
    initials,
    language: payload.language,
    unitSystem: payload.unitSystem,
    appMode: 'simple',
    activeHouseholdId: '22222222-2222-4222-8222-222222222222',
    activeHousehold: {
      id: '22222222-2222-4222-8222-222222222222',
      name: `${payload.displayName}'s Kitchen`,
      role: 'owner',
    },
    dailyKcalGoal: null,
    dailyProteinGoal: null,
    dailyCarbsGoal: null,
    dailyFatGoal: null,
    createdAt: now,
    updatedAt: now,
  };
}

function buildLoggedInUser(email: string): UserProfile {
  const now = new Date().toISOString();
  return {
    id: '11111111-1111-4111-8111-111111111111',
    email,
    displayName: 'Anna Kowalska',
    initials: 'AK',
    language: 'en',
    unitSystem: 'metric',
    appMode: 'simple',
    activeHouseholdId: '22222222-2222-4222-8222-222222222222',
    activeHousehold: {
      id: '22222222-2222-4222-8222-222222222222',
      name: "Anna Kowalska's Kitchen",
      role: 'owner',
    },
    dailyKcalGoal: 2000,
    dailyProteinGoal: 120,
    dailyCarbsGoal: 220,
    dailyFatGoal: 65,
    createdAt: now,
    updatedAt: now,
  };
}

async function fulfillJson(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

async function handleApiRoute(route: Route, state: MockApiSession): Promise<void> {
  const req = route.request();
  const path = new URL(req.url()).pathname;
  const method = req.method();
  const key = `${method} ${path}`;

  switch (key) {
    case 'GET /api/auth/me':
    case 'GET /api/users/me': {
      if (!state.user) {
        await fulfillJson(route, 401, { statusCode: 401, message: 'Unauthorized' });
        return;
      }
      await fulfillJson(route, 200, state.user);
      return;
    }
    case 'POST /api/auth/register': {
      state.user = buildRegisteredUser(req.postData() ?? '{}');
      await fulfillJson(route, 201, { user: state.user, accessToken: 'e2e-jwt-token' });
      return;
    }
    case 'POST /api/auth/login': {
      const payload = LoginSchema.parse(JSON.parse(req.postData() ?? '{}'));
      if (payload.password === 'WrongPassword!') {
        await fulfillJson(route, 401, { statusCode: 401, message: 'Invalid email or password' });
        return;
      }
      state.user = buildLoggedInUser(payload.email);
      await fulfillJson(route, 200, { user: state.user, accessToken: 'e2e-jwt-token' });
      return;
    }
    case 'POST /api/auth/logout': {
      state.user = null;
      await fulfillJson(route, 200, { message: 'Logged out' });
      return;
    }
    case 'PATCH /api/users/me': {
      if (!state.user) {
        await fulfillJson(route, 401, { statusCode: 401, message: 'Unauthorized' });
        return;
      }
      const patch = UpdateUserPreferencesSchema.parse(JSON.parse(req.postData() ?? '{}'));
      state.user = { ...state.user, ...patch, updatedAt: new Date().toISOString() };
      await fulfillJson(route, 200, state.user);
      return;
    }
    default: {
      await route.continue();
    }
  }
}

export async function installKajetApiMock(page: Page, initialUser: UserProfile | null = null): Promise<MockApiSession> {
  const state: MockApiSession = {
    user: initialUser ? structuredClone(initialUser) : null,
  };

  await page.route('**/api/**', route => handleApiRoute(route, state));
  return state;
}
