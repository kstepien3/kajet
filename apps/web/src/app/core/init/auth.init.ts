import { inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AuthStore } from '@/core/auth';

export function initializeAuth(): () => Promise<unknown> {
  return () => firstValueFrom(inject(AuthStore).hydrateSession());
}
