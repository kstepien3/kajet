import type { StandardSchemaV1 } from '@standard-schema/spec';

export type Issue = StandardSchemaV1.Issue;

/**
 * Structural view of the extra props Zod 4 attaches to issues beyond the
 * StandardSchemaV1 contract (`code`, `origin`, bound/format info). Kept
 * optional so both the declared `Issue` type and Zod's concrete issues are
 * assignable without casts.
 */
export interface StructuredIssue extends Issue {
  code?: string;
  origin?: string;
  minimum?: number;
  maximum?: number;
  inclusive?: boolean;
  expected?: string;
  format?: string;
}
