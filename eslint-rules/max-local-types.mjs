/**
 * Local Kajet ESLint rule.
 *
 * Component and helper files tend to accumulate small view-model interfaces next
 * to the implementation. This rule enforces the repo's `*.types.ts` convention:
 * when a module declares more than `max` file-local (non-exported) top-level
 * types, every one of them is reported so the group can move to a dedicated
 * `<module>.types.ts` file (co-located, or the module's existing types file)
 * and be imported from there.
 *
 * Exported declarations are wrapped in `ExportNamedDeclaration` by the
 * TypeScript parser, so direct `Program` children of type-declaration nodes are
 * exactly the file-local ones — public module types are never counted.
 */

const TYPE_DECLARATION_NODES = new Set(['TSInterfaceDeclaration', 'TSTypeAliasDeclaration']);

function basename(filePath) {
  const normalized = filePath.replaceAll('\\', '/');
  const lastSlash = normalized.lastIndexOf('/');
  return lastSlash === -1 ? normalized : normalized.slice(lastSlash + 1);
}

export const maxLocalTypes = {
  meta: {
    type: 'layout',
    docs: {
      description:
        'Require more than one file-local (non-exported) top-level type declaration to live in a *.types.ts module',
    },
    schema: [
      {
        type: 'object',
        properties: {
          max: {
            type: 'integer',
            minimum: 1,
            description: 'Maximum number of file-local top-level type declarations allowed per file.',
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      moveLocalTypes:
        'This file declares {{ count }} local top-level types (limit {{ max }}). Move them into a *.types.ts module (e.g. "{{ target }}") and import them from there.',
    },
  },
  create(context) {
    const max = context.options[0]?.max ?? 1;
    const declarations = [];

    return {
      Program(program) {
        for (const statement of program.body) {
          if (TYPE_DECLARATION_NODES.has(statement.type)) {
            declarations.push(statement);
          }
        }

        if (declarations.length <= max) return;

        const sourceFile = context.filename;
        const target = `${basename(sourceFile).replace(/\.ts$/, '')}.types.ts`;

        for (const node of declarations) {
          context.report({
            node,
            messageId: 'moveLocalTypes',
            data: { count: declarations.length, max, target },
          });
        }
      },
    };
  },
};
