import { inject } from '@angular/core';

import { ThemeService } from '@/core/theme';

export function initializeTheme(): () => void {
  return (): void => {
    inject(ThemeService);
  };
}
