export interface AuthenticatedUser {
  id: string;
  email: string;
}

export function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  return (
    'id' in value &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    'email' in value &&
    typeof value.email === 'string' &&
    value.email.length > 0
  );
}
