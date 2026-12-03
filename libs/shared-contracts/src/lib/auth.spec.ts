import {
  AuthSessionSchema,
  deriveInitials,
  HouseholdSummarySchema,
  LoginSchema,
  LogoutResponseSchema,
  RegisterSchema,
  UpdateUserPreferencesSchema,
  UserProfileSchema,
} from '../index';

describe('auth and user contracts', () => {
  it('should accept valid registration payload with defaults and normalize email', () => {
    const parsed = RegisterSchema.parse({
      email: '  Anna.Kowalska@Example.COM ',
      password: 'correct-horse-battery',
      displayName: '  Anna Kowalska  ',
    });

    expect(parsed).toEqual({
      email: 'anna.kowalska@example.com',
      password: 'correct-horse-battery',
      displayName: 'Anna Kowalska',
      language: 'en',
      unitSystem: 'metric',
    });
  });

  it('should derive initials from first and last name, single word, or email fallback', () => {
    expect(deriveInitials('Konrad Stepień')).toBe('KS');
    expect(deriveInitials('Jan Maria Kowalski')).toBe('JK');
    expect(deriveInitials('Anna')).toBe('AN');
    expect(deriveInitials('A')).toBe('A');
    expect(deriveInitials('   ', 'kord@example.com')).toBe('KO');
    expect(deriveInitials('   ', '')).toBe('M');
  });

  it('should reject registration with short password, invalid email, or blank displayName', () => {
    const shortPassword = RegisterSchema.safeParse({
      email: 'anna@example.com',
      password: 'short',
      displayName: 'Anna',
    });
    expect(shortPassword.success).toBe(false);

    const badEmail = RegisterSchema.safeParse({
      email: 'not-an-email',
      password: 'longenoughpassword',
      displayName: 'Anna',
    });
    expect(badEmail.success).toBe(false);

    const blankDisplayName = RegisterSchema.safeParse({
      email: 'anna@example.com',
      password: 'longenoughpassword',
      displayName: '   ',
    });
    expect(blankDisplayName.success).toBe(false);
  });

  it('should validate login payload and reject empty password', () => {
    const valid = LoginSchema.parse({
      email: 'USER@Example.com',
      password: 'password123',
    });
    expect(valid).toEqual({
      email: 'user@example.com',
      password: 'password123',
    });

    const emptyPassword = LoginSchema.safeParse({
      email: 'user@example.com',
      password: '',
    });
    expect(emptyPassword.success).toBe(false);
  });

  it('should validate HouseholdSummary, UserProfile, AuthSession, and LogoutResponse', () => {
    const household = HouseholdSummarySchema.parse({
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: "Anna's Kitchen",
      role: 'owner',
    });

    const profile = UserProfileSchema.parse({
      id: '550e8400-e29b-41d4-a716-446655440001',
      email: 'anna@example.com',
      displayName: 'Anna',
      initials: 'AK',
      language: 'pl',
      unitSystem: 'metric',
      appMode: 'simple',
      activeHouseholdId: household.id,
      activeHousehold: household,
      dailyKcalGoal: 2100,
      dailyProteinGoal: 130,
      dailyCarbsGoal: 220,
      dailyFatGoal: 70,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    });

    const session = AuthSessionSchema.safeParse({
      user: profile,
      accessToken: 'header.payload.signature',
    });
    expect(session.success).toBe(true);

    const logout = LogoutResponseSchema.safeParse({ message: 'Logged out' });
    expect(logout.success).toBe(true);
  });

  it('should validate preference updates and reject negative macro goals or invalid enums', () => {
    const validUpdate = UpdateUserPreferencesSchema.parse({
      displayName: 'Anna K.',
      language: 'pl',
      unitSystem: 'imperial',
      appMode: 'macro',
      dailyKcalGoal: 1950,
      dailyProteinGoal: null,
    });
    expect(validUpdate.appMode).toBe('macro');
    expect(validUpdate.dailyProteinGoal).toBeNull();

    const negativeKcal = UpdateUserPreferencesSchema.safeParse({
      dailyKcalGoal: -100,
    });
    expect(negativeKcal.success).toBe(false);

    const negativeFat = UpdateUserPreferencesSchema.safeParse({
      dailyFatGoal: -1,
    });
    expect(negativeFat.success).toBe(false);

    const invalidMode = UpdateUserPreferencesSchema.safeParse({
      appMode: 'diet',
    });
    expect(invalidMode.success).toBe(false);
  });
});
