import type { UserProfile } from '@kajet/shared-contracts';

export interface E2EMemberCredentials {
  email: string;
  password: string;
  displayName: string;
  user: UserProfile;
}

export interface E2ETestFixtures {
  trackEmail: (email: string) => void;
  seededMember: E2EMemberCredentials;
  signedInMember: E2EMemberCredentials;
}

export interface E2EWorkerFixtures {
  e2eDbLifecycle: void;
}
