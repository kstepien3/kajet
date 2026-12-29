import { Pipe, type PipeTransform } from '@angular/core';

import { deriveInitials } from '@kajet/shared-contracts';

@Pipe({ name: 'initials' })
export class InitialsPipe implements PipeTransform {
  transform(value: string | null | undefined, fallbackEmail = ''): string {
    const trimmedName = value?.trim() ?? '';
    const trimmedEmail = fallbackEmail.trim();
    if (!trimmedName && !trimmedEmail) return '';

    return deriveInitials(trimmedName, trimmedEmail);
  }
}
