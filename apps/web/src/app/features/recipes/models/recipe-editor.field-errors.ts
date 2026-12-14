interface FieldStateForErrors {
  readonly invalid: () => boolean;
  readonly touched: () => boolean;
  readonly dirty: () => boolean;
  readonly errors: () => readonly { readonly message?: string }[];
}

/**
 * Returns a field's validation errors only once it is invalid and the user has
 * touched or dirty-ed it, so freshly rendered forms never show errors.
 */
export function errorsWhenDirtyOrTouched(state: FieldStateForErrors): readonly { readonly message?: string }[] {
  return state.invalid() && (state.touched() || state.dirty()) ? state.errors() : [];
}
