import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'zenError',
})
export class ZenErrorPipe implements PipeTransform {
  transform(error: unknown, fieldPrefix?: string): string {
    if (!error || typeof error !== 'object') {
      return '';
    }

    if ('message' in error && typeof error.message === 'string' && error.message.trim().length > 0) {
      return error.message;
    }

    if (!('kind' in error) || typeof error.kind !== 'string' || error.kind.length === 0) {
      return '';
    }

    const prefix = fieldPrefix ? `${fieldPrefix.toUpperCase()}_` : '';
    let kind = error.kind.toUpperCase();
    if (prefix && kind === 'EMAIL') {
      kind = 'INVALID';
    }

    return `ERRORS.${prefix}${kind}`;
  }
}
