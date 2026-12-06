import { inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import type { StandardSchemaV1 } from '@standard-schema/spec';

type Issue = StandardSchemaV1.Issue;

/**
 * Structural view of the extra props Zod 4 attaches to issues beyond the
 * StandardSchemaV1 contract (`code`, `origin`, bound/format info). Kept
 * optional so both the declared `Issue` type and Zod's concrete issues are
 * assignable without casts.
 */
interface StructuredIssue extends Issue {
  code?: string;
  origin?: string;
  minimum?: number;
  maximum?: number;
  expected?: string;
  format?: string;
}

/**
 * Maps a Zod 4 issue to a generic, i18n-free Transloco key. Bounds are
 * exposed as `{{min}}`/`{{max}}` interpolation params on the mapped key.
 */
function mapIssueToKey(issue: StructuredIssue): string | undefined {
  switch (issue.code) {
    case 'too_small':
      if (issue.origin === 'string') {
        // Zod trims before `min(1)`, so a too-small string of minimum 1 means
        // the field was empty (or whitespace-only): treat it as required.
        return issue.minimum === 1 ? 'ERRORS.REQUIRED' : 'ERRORS.MIN_LENGTH';
      }
      if (issue.origin === 'number') return 'ERRORS.MIN';
      return undefined;
    case 'too_big':
      if (issue.origin === 'string') return 'ERRORS.MAX_LENGTH';
      if (issue.origin === 'number') return 'ERRORS.MAX';
      return undefined;
    case 'invalid_type':
      // `.int()` failures report expected "int" (format "safeint"); any other
      // wrong-type issue is a defensive fallback to the required message.
      if (issue.expected === 'int' || issue.format === 'safeint') return 'ERRORS.INTEGER';
      return 'ERRORS.REQUIRED';
    case 'invalid_value':
      return 'ERRORS.INVALID_VALUE';
    case 'invalid_format':
      // Zod 4 reports `.email()` as `invalid_format` with `format: 'email'`.
      return issue.format === 'email' ? 'ERRORS.EMAIL_INVALID' : undefined;
    default:
      return undefined;
  }
}

/**
 * Wraps a StandardSchemaV1 schema (e.g. Zod) so every issue is resolved
 * through TranslocoService in the active language. Zod issue codes are mapped
 * to generic `ERRORS.*` keys; bound violations carry `minimum`/`maximum` that
 * feed `{{min}}`/`{{max}}` interpolation params.
 *
 * Validation output reactively depends on the active language, so Signal
 * Forms re-renders translated errors when the user switches languages.
 *
 * Must be called eagerly in an injection context (e.g. a component field
 * initializer) because it injects `TranslocoService`.
 */
export function withTranslatedSchema<T>(schema: StandardSchemaV1<T>): StandardSchemaV1<T> {
  const transloco = inject(TranslocoService);
  const activeLang = toSignal(transloco.langChanges$, { initialValue: transloco.getActiveLang() });

  const standard = schema['~standard'];

  return {
    '~standard': {
      version: 1,
      vendor: standard.vendor,
      validate: (value: unknown): StandardSchemaV1.Result<T> | Promise<StandardSchemaV1.Result<T>> => {
        void activeLang();
        const result = standard.validate(value);
        // Zod's standard-schema validation is synchronous; keep the async path
        // typed correctly without type assertions.
        if (result instanceof Promise) {
          return result.then(res => {
            if (!res.issues) return res;
            return { issues: res.issues.map(issue => translateIssue(transloco, issue)) };
          });
        }
        if (!result.issues) return result;
        return {
          issues: result.issues.map(issue => translateIssue(transloco, issue)),
        };
      },
    },
  };
}

function translateIssue(transloco: TranslocoService, issue: Issue): Issue {
  const structured: StructuredIssue = issue;
  const key = mapIssueToKey(structured) ?? issue.message;

  const params: Record<string, unknown> = {};
  if (typeof structured.minimum === 'number') params['min'] = structured.minimum;
  if (typeof structured.maximum === 'number') params['max'] = structured.maximum;

  const message = transloco.translate(key, params);
  return message === key ? issue : { ...issue, message };
}
