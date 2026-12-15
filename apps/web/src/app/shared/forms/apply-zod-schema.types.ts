import type { PathKind, SchemaPath, SchemaPathRules, SchemaPathTree } from '@angular/forms/signals';

/** Structural view of the JSON Schema nodes produced by `z.toJSONSchema`. */
export interface JsonSchemaNode {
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

export interface FieldConstraints {
  required: boolean;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
}

export type ChildTree<TPathKind extends PathKind> = Readonly<
  Record<string, SchemaPath<unknown, SchemaPathRules.Supported, TPathKind>>
>;

export type NumericChildTree<TPathKind extends PathKind> = Readonly<
  Record<string, SchemaPath<number, SchemaPathRules.Supported, TPathKind>>
>;

export type ObjectChildTree<TPathKind extends PathKind> = Readonly<
  Record<string, SchemaPathTree<Record<string, unknown>, TPathKind>>
>;

export type ArrayChildTree<TPathKind extends PathKind> = Readonly<
  Record<string, SchemaPath<readonly Record<string, unknown>[], SchemaPathRules.Supported, TPathKind>>
>;
