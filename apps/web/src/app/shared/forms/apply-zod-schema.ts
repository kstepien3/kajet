import {
  applyEach,
  MAX,
  MAX_LENGTH,
  MAX_NUMBER,
  metadata,
  MIN,
  MIN_LENGTH,
  MIN_NUMBER,
  PathKind,
  REQUIRED,
  type SchemaPath,
  type SchemaPathRules,
  type SchemaPathTree,
  validateStandardSchema,
} from '@angular/forms/signals';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';

import { withTranslatedSchema } from './with-translated-schema';

/** Structural view of the JSON Schema nodes produced by `z.toJSONSchema`. */
interface JsonSchemaNode {
  type?: string | readonly string[];
  anyOf?: readonly JsonSchemaNode[];
  properties?: Readonly<Record<string, unknown>>;
  required?: readonly string[];
  items?: unknown;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  exclusiveMinimum?: number;
  maximum?: number;
  exclusiveMaximum?: number;
}

function isJsonSchemaNode(value: unknown): value is JsonSchemaNode {
  return typeof value === 'object' && value !== null;
}

function includesNull(type: JsonSchemaNode['type']): boolean {
  return type === 'null' || (Array.isArray(type) && type.includes('null'));
}

function unwrapBranch(node: JsonSchemaNode): { nullable: boolean; branch: JsonSchemaNode } {
  const branches = (node.anyOf ?? []).filter(isJsonSchemaNode);
  const nullable = includesNull(node.type) || branches.some(branch => includesNull(branch.type));
  const branch = branches.find(entry => !includesNull(entry.type)) ?? node;
  return { nullable, branch };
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
  const { nullable, branch } = unwrapBranch(node);

  return {
    required: required && !nullable,
    minLength: branch.minLength,
    maxLength: branch.maxLength,
    // Signal Forms bound metadata is inclusive-only, so exclusive bounds fold onto minimum/maximum.
    minimum: branch.minimum ?? branch.exclusiveMinimum,
    maximum: branch.maximum ?? branch.exclusiveMaximum,
  };
}

/**
 * Mirrors the constraints of one field onto its Signal Forms control metadata.
 * `MIN`/`MAX` use the same key indirection as Angular's own validators so the
 * field state exposes the concrete bounds to `[formField]` bindings.
 */
function registerMetadata<TPathKind extends PathKind>(
  path: SchemaPath<unknown, SchemaPathRules.Supported, TPathKind>,
  numericPath: SchemaPath<number, SchemaPathRules.Supported, TPathKind>,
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

type ChildTree<TPathKind extends PathKind> = Readonly<
  Record<string, SchemaPath<unknown, SchemaPathRules.Supported, TPathKind>>
>;

type NumericChildTree<TPathKind extends PathKind> = Readonly<
  Record<string, SchemaPath<number, SchemaPathRules.Supported, TPathKind>>
>;

type ObjectChildTree<TPathKind extends PathKind> = Readonly<
  Record<string, SchemaPathTree<Record<string, unknown>, TPathKind>>
>;

type ArrayChildTree<TPathKind extends PathKind> = Readonly<
  Record<string, SchemaPath<readonly Record<string, unknown>[], SchemaPathRules.Supported, TPathKind>>
>;

function applyNodeMetadata<TPathKind extends PathKind>(
  tree: ChildTree<TPathKind>,
  numericTree: NumericChildTree<TPathKind>,
  objectTree: ObjectChildTree<TPathKind>,
  arrayTree: ArrayChildTree<TPathKind>,
  node: JsonSchemaNode,
  allowRequired = true
): void {
  const properties = node.properties;
  if (!properties) return;

  const requiredFields = new Set(node.required ?? []);

  for (const [fieldName, rawChild] of Object.entries(properties)) {
    if (!isJsonSchemaNode(rawChild)) continue;

    const path = tree[fieldName];
    const numericPath = numericTree[fieldName];
    if (!path || !numericPath) continue;

    const isFieldRequired = allowRequired && requiredFields.has(fieldName);
    const constraints = readConstraints(rawChild, isFieldRequired);
    registerMetadata(path, numericPath, constraints);

    const { nullable, branch } = unwrapBranch(rawChild);
    if (branch.properties) {
      const childObjectPath = objectTree[fieldName];
      if (childObjectPath) {
        applyObjectSchemaMetadata(childObjectPath, branch, isFieldRequired && !nullable);
      }
    }

    if (isJsonSchemaNode(branch.items)) {
      const itemSchema = branch.items;
      const arrayPath = arrayTree[fieldName];
      if (arrayPath) {
        applyEach(arrayPath, itemPath => {
          applyObjectSchemaMetadata(itemPath, itemSchema, true);
        });
      }
    }
  }
}

function applyObjectSchemaMetadata<TModel extends Record<string, unknown>, TPathKind extends PathKind>(
  schemaPath: SchemaPathTree<TModel, TPathKind>,
  node: JsonSchemaNode,
  allowRequired: boolean
): void {
  const tree: ChildTree<PathKind.Child> = schemaPath;
  const numericTree: NumericChildTree<PathKind.Child> = schemaPath;
  const objectTree: ObjectChildTree<PathKind.Child> = schemaPath;
  const arrayTree: ArrayChildTree<PathKind.Child> = schemaPath;
  applyNodeMetadata(tree, numericTree, objectTree, arrayTree, node, allowRequired);
}

/**
 * Registers a Zod schema as the validation source for a flat, nested, or
 * dynamic-array object form and mirrors its constraints as Signal Forms control
 * metadata, so custom controls receive `required`/`min`/`max`/`maxLength`
 * bindings automatically at every level of the tree.
 *
 * Call synchronously inside the `form()` schema builder: that runs in an
 * injection context, which `withTranslatedSchema` needs for `TranslocoService`.
 */
export function applyZodSchema<TModel extends object, TOutput = TModel>(
  schemaPath: SchemaPath<TModel> & SchemaPathTree<TModel>,
  zodSchema: z.ZodType<TOutput, TModel>
): void {
  const translated = withTranslatedSchema(zodSchema);
  const validator: StandardSchemaV1<unknown> = {
    '~standard': {
      version: 1,
      vendor: translated['~standard'].vendor,
      validate: value => translated['~standard'].validate(value),
    },
  };
  validateStandardSchema(schemaPath, () => validator);

  // Input mode describes what the form must supply: fields with schema
  // defaults are pre-filled and therefore not marked required.
  const jsonSchema = z.toJSONSchema(zodSchema, { io: 'input', unrepresentable: 'any' });
  if (!isJsonSchemaNode(jsonSchema)) return;

  const { branch } = unwrapBranch(jsonSchema);
  const tree: ChildTree<PathKind.Child> = schemaPath;
  const numericTree: NumericChildTree<PathKind.Child> = schemaPath;
  const objectTree: ObjectChildTree<PathKind.Child> = schemaPath;
  const arrayTree: ArrayChildTree<PathKind.Child> = schemaPath;
  applyNodeMetadata(tree, numericTree, objectTree, arrayTree, branch);
}
