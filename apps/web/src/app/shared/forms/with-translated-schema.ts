import { inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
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
  inclusive?: boolean;
  expected?: string;
  format?: string;
}

const CUSTOM_MESSAGE_KEY_MAP: ReadonlyMap<string, string> = new Map([
  ['totalTimeMinutes cannot be less than activeTimeMinutes', marker('ERRORS.TOTAL_TIME_BELOW_ACTIVE')],
  ['Imported recipes are strictly private and cannot be published', marker('ERRORS.IMPORTED_RECIPE_PRIVATE')],
  ['Ingredient requires either productId or customName', marker('ERRORS.INGREDIENT_NAME_REQUIRED')],
]);

function mapCustomMessageToKey(message: string): string | undefined {
  const exact = CUSTOM_MESSAGE_KEY_MAP.get(message);
  if (exact) return exact;
  if (message.startsWith('Duplicate micro-step id')) return marker('ERRORS.STEP_DUPLICATE_ID');
  if (message.includes('depends on unknown or later step')) return marker('ERRORS.STEP_DEPENDENCY_INVALID');
  if (message.includes('references missing ingredientId')) return marker('ERRORS.STEP_INGREDIENT_MISSING');
  return undefined;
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
        return issue.minimum === 1 ? marker('ERRORS.REQUIRED') : marker('ERRORS.MIN_LENGTH');
      }
      if (issue.origin === 'number') {
        return issue.inclusive === false ? marker('ERRORS.MIN_EXCLUSIVE') : marker('ERRORS.MIN');
      }
      if (issue.origin === 'array') {
        return issue.minimum === 1 ? marker('ERRORS.MIN_ITEMS_ONE') : marker('ERRORS.MIN_ITEMS');
      }
      return undefined;
    case 'too_big':
      if (issue.origin === 'string') return marker('ERRORS.MAX_LENGTH');
      if (issue.origin === 'number') return marker('ERRORS.MAX');
      if (issue.origin === 'array') return marker('ERRORS.MAX_ITEMS');
      return undefined;
    case 'invalid_type':
      // `.int()` failures report expected "int" (format "safeint"); any other
      // wrong-type issue is a defensive fallback to the required message.
      if (issue.expected === 'int' || issue.format === 'safeint') return marker('ERRORS.INTEGER');
      return marker('ERRORS.REQUIRED');
    case 'invalid_value':
      return marker('ERRORS.INVALID_VALUE');
    case 'invalid_format':
      if (issue.format === 'email') return marker('ERRORS.EMAIL_INVALID');
      if (issue.format === 'url') return marker('ERRORS.URL_INVALID');
      return undefined;
    case 'custom':
      return mapCustomMessageToKey(issue.message);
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
export function withTranslatedSchema<TInput, TOutput = TInput>(
  schema: StandardSchemaV1<TInput, TOutput>
): StandardSchemaV1<TInput, TOutput> {
  const transloco = inject(TranslocoService);
  const activeLang = toSignal(transloco.langChanges$, { initialValue: transloco.getActiveLang() });

  const standard = schema['~standard'];

  return {
    '~standard': {
      version: 1,
      vendor: standard.vendor,
      validate: (value: unknown): StandardSchemaV1.Result<TOutput> | Promise<StandardSchemaV1.Result<TOutput>> => {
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
