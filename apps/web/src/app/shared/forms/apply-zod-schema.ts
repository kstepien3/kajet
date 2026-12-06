import {
  MAX,
  MAX_LENGTH,
  MAX_NUMBER,
  metadata,
  MIN,
  MIN_LENGTH,
  MIN_NUMBER,
  REQUIRED,
  type SchemaPath,
  type SchemaPathTree,
  validateStandardSchema,
} from '@angular/forms/signals';
import { z } from 'zod';

import { withTranslatedSchema } from './with-translated-schema';

/** Structural view of the JSON Schema nodes produced by `z.toJSONSchema`. */
interface JsonSchemaNode {
  type?: string | readonly string[];
  anyOf?: readonly JsonSchemaNode[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
}

function isJsonSchemaNode(value: unknown): value is JsonSchemaNode {
  return typeof value === 'object' && value !== null;
}

function includesNull(type: JsonSchemaNode['type']): boolean {
  return type === 'null' || (Array.isArray(type) && type.includes('null'));
}

interface FieldConstraints {
  required: boolean;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
}

/**
 * Flattens a (possibly nullable) JSON Schema node into the constraints that
 * Signal Forms can mirror as control metadata. A field is required only when
 * the schema lists it as required and does not allow `null`; nullable numeric
 * fields still expose their bounds from the non-null branch.
 */
function readConstraints(node: JsonSchemaNode, required: boolean): FieldConstraints {
  const branches = (node.anyOf ?? []).filter(isJsonSchemaNode);
  const nullable = includesNull(node.type) || branches.some(branch => includesNull(branch.type));
  const bound = branches.find(branch => !includesNull(branch.type)) ?? node;

  return {
    required: required && !nullable,
    minLength: bound.minLength,
    maxLength: bound.maxLength,
    minimum: bound.minimum,
    maximum: bound.maximum,
  };
}

/**
 * Mirrors the constraints of one field onto its Signal Forms control metadata.
 * `MIN`/`MAX` use the same key indirection as Angular's own validators so the
 * field state exposes the concrete bounds to `[formField]` bindings.
 */
function registerMetadata(
  path: SchemaPath<unknown>,
  numericPath: SchemaPath<number>,
  constraints: FieldConstraints
): void {
  const { required, minLength, maxLength, minimum, maximum } = constraints;

  if (required) metadata(path, REQUIRED, () => true);
  if (minLength !== undefined) metadata(path, MIN_LENGTH, () => minLength);
  if (maxLength !== undefined) metadata(path, MAX_LENGTH, () => maxLength);
  if (minimum !== undefined) {
    metadata(numericPath, MIN, () => MIN_NUMBER);
    metadata(numericPath, MIN_NUMBER, () => minimum);
  }
  if (maximum !== undefined) {
    metadata(numericPath, MAX, () => MAX_NUMBER);
    metadata(numericPath, MAX_NUMBER, () => maximum);
  }
}

/**
 * Registers a Zod schema as the validation source for a flat object form and
 * mirrors its constraints as Signal Forms control metadata, so custom controls
 * receive `required`/`min`/`max`/`maxLength` bindings automatically.
 *
 * Call synchronously inside the `form()` schema builder: that runs in an
 * injection context, which `withTranslatedSchema` needs for `TranslocoService`.
 *
 * The path is typed as the intersection with `SchemaPath` because
 * `validateStandardSchema` needs it when `TModel` is generic; a concrete
 * `SchemaPathTree` already includes it.
 */
export function applyZodSchema<TModel extends object>(
  schemaPath: SchemaPath<TModel> & SchemaPathTree<TModel>,
  zodSchema: z.ZodType<TModel>
): void {
  validateStandardSchema(schemaPath, withTranslatedSchema(zodSchema));

  // Input mode describes what the form must supply: fields with schema
  // defaults are pre-filled and therefore not marked required.
  const jsonSchema = z.toJSONSchema(zodSchema, { io: 'input' });
  const properties = jsonSchema.properties;
  if (!properties) return;

  const requiredFields = new Set(jsonSchema.required ?? []);
  // `SchemaPathTree<TModel>` is a mapped type that cannot be indexed by the
  // runtime field names taken from the JSON Schema, so widen it to plain
  // records. `numericTree` is only read for fields the schema marks numeric.
  const tree: Record<string, SchemaPath<unknown>> = schemaPath;
  const numericTree: Record<string, SchemaPath<number>> = schemaPath;

  for (const [fieldName, node] of Object.entries(properties)) {
    if (!isJsonSchemaNode(node)) continue;

    const path = tree[fieldName];
    const numericPath = numericTree[fieldName];
    if (!path || !numericPath) continue;

    registerMetadata(path, numericPath, readConstraints(node, requiredFields.has(fieldName)));
  }
}
