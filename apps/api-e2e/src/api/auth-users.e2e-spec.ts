import { randomUUID } from 'node:crypto';

import { AppModule } from '@api/app.module';
import { buildSwaggerDocument, HttpExceptionFilter, PrismaService, SESSION_COOKIE_NAME } from '@core/index';
import { AuthSessionSchema } from '@kajet/shared-contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';

describe('Auth & Users endpoints (E2E)', () => {
  async function setup() {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    const app = moduleRef.createNestApplication<INestApplication<App>>();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useLogger(false);
    await app.init();

    const prisma = app.get(PrismaService);
    const createdUserIds: string[] = [];
    const createdHouseholdIds: string[] = [];

    return {
      app,
      prisma,
      http: request(app.getHttpServer()),
      agent: request.agent(app.getHttpServer()),
      trackUser: (userId: string, householdId?: string | null) => {
        createdUserIds.push(userId);
        if (householdId) {
          createdHouseholdIds.push(householdId);
        }
      },
      cleanup: async () => {
        if (createdUserIds.length > 0) {
          await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
        }
        if (createdHouseholdIds.length > 0) {
          await prisma.household.deleteMany({ where: { id: { in: createdHouseholdIds } } });
        }
        await app.close();
      },
    };
  }

  it('should register with default Household, authenticate via cookie and Bearer, update preferences, and logout when valid', async () => {
    const { http, agent, prisma, trackUser, cleanup } = await setup();
    const email = `e2e-${randomUUID()}@example.com`;

    try {
      const registerRes = await agent
        .post('/api/auth/register')
        .send({
          email,
          password: 'correct-horse-battery',
          displayName: 'Jan Kowalski',
        })
        .expect(201);

      expect(registerRes.headers['set-cookie']).toBeDefined();
      const setCookieHeader = String(registerRes.headers['set-cookie']);
      expect(setCookieHeader).toContain(`${SESSION_COOKIE_NAME}=`);
      expect(setCookieHeader).toContain('HttpOnly');

      const { user, accessToken } = AuthSessionSchema.parse(registerRes.body);
      trackUser(user.id, user.activeHouseholdId);

      expect(user.email).toBe(email);
      expect(user.initials).toBe('JK');
      expect(user.appMode).toBe('simple');
      expect(user.language).toBe('en');
      expect(user.unitSystem).toBe('metric');
      expect(user.activeHousehold).toEqual({
        id: user.activeHouseholdId,
        name: "Jan Kowalski's Kitchen",
        role: 'owner',
      });
      expect('passwordHash' in (registerRes.body.user as Record<string, unknown>)).toBe(false);
      expect(typeof accessToken).toBe('string');

      const membership = await prisma.householdMember.findUnique({
        where: {
          householdId_userId: {
            householdId: user.activeHouseholdId ?? '',
            userId: user.id,
          },
        },
      });
      expect(membership?.role).toBe('owner');

      const duplicateRes = await http
        .post('/api/auth/register')
        .send({
          email: email.toUpperCase(),
          password: 'another-valid-password',
          displayName: 'Duplicate User',
        })
        .expect(409);
      expect(duplicateRes.body.statusCode).toBe(409);

      const bearerMe = await http.get('/api/users/me').set('Authorization', `Bearer ${accessToken}`).expect(200);
      expect(bearerMe.body.id).toBe(user.id);

      const cookieMe = await agent.get('/api/auth/me').expect(200);
      expect(cookieMe.body.id).toBe(user.id);

      await http
        .patch('/api/users/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ dailyKcalGoal: -50 })
        .expect(400);

      const updated = await http
        .patch('/api/users/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          displayName: 'Jan K.',
          initials: 'JKO',
          language: 'pl',
          unitSystem: 'imperial',
          appMode: 'macro',
          dailyKcalGoal: 2200,
          dailyProteinGoal: 140,
          dailyCarbsGoal: 230,
          dailyFatGoal: 75,
        })
        .expect(200);

      expect(updated.body).toMatchObject({
        id: user.id,
        displayName: 'Jan K.',
        initials: 'JKO',
        language: 'pl',
        unitSystem: 'imperial',
        appMode: 'macro',
        dailyKcalGoal: 2200,
        dailyProteinGoal: 140,
        dailyCarbsGoal: 230,
        dailyFatGoal: 75,
      });

      const logoutRes = await agent.post('/api/auth/logout').expect(200);
      expect(logoutRes.body).toEqual({ message: 'Logged out' });

      await agent.get('/api/auth/me').expect(401);

      await http.post('/api/auth/login').send({ email, password: 'wrong-password' }).expect(401);

      const loginRes = await agent
        .post('/api/auth/login')
        .send({ email, password: 'correct-horse-battery' })
        .expect(200);
      expect(loginRes.body.user.appMode).toBe('macro');

      const afterLoginMe = await agent.get('/api/users/me').expect(200);
      expect(afterLoginMe.body.dailyKcalGoal).toBe(2200);
    } finally {
      await cleanup();
    }
  });

  it('should enforce 401 and 400 when authentication is missing or payloads are invalid', async () => {
    const { http, cleanup } = await setup();

    try {
      await http.get('/api/auth/me').expect(401);
      await http.get('/api/users/me').expect(401);
      await http.patch('/api/users/me').send({ appMode: 'macro' }).expect(401);

      await http.post('/api/auth/login').send({ email: 'missing@example.com', password: 'wrong-password' }).expect(401);

      await http
        .post('/api/auth/register')
        .send({ email: 'bad-email', password: 'short', displayName: '' })
        .expect(400);
    } finally {
      await cleanup();
    }
  });

  it('should expose auth and users endpoints cleanly when Swagger OpenAPI doc is generated', async () => {
    const { app, cleanup } = await setup();

    try {
      const doc = buildSwaggerDocument(app);

      expect(doc.paths['/api/auth/register']?.post).toBeDefined();
      expect(doc.paths['/api/auth/login']?.post).toBeDefined();
      expect(doc.paths['/api/auth/logout']?.post).toBeDefined();
      expect(doc.paths['/api/auth/me']?.get).toBeDefined();
      expect(doc.paths['/api/users/me']?.get).toBeDefined();
      expect(doc.paths['/api/users/me']?.patch).toBeDefined();
      expect(doc.components?.securitySchemes?.['user-jwt']).toBeDefined();
      expect(doc.components?.securitySchemes?.[SESSION_COOKIE_NAME]).toBeDefined();
    } finally {
      await cleanup();
    }
  });
});
