/**
 * Local Kajet ESLint rule.
 *
 * Files defining a class (such as Angular services/components or API controllers)
 * tend to accumulate file-local constants and helper functions at module scope.
 * This rule requires non-exported top-level variables and functions in such files
 * to live inside the class (e.g. as `private readonly` / `#` fields or methods).
 *
 * Exported declarations are wrapped in `ExportNamedDeclaration`, so direct
 * `Program` children are strictly file-local. Declarations referenced inside a
 * decorator (where class members are unreachable) are allowed by default.
 */

const DEFAULT_DECORATORS = [
  // Angular
  'Component',
  'Directive',
  'Injectable',
  'Service',
  'Pipe',
  'NgModule',
  // NestJS / API
  'Controller',
  'Module',
];

function unwrapClassDeclaration(statement) {
  if (statement.type === 'ClassDeclaration') return statement;
  if (
    (statement.type === 'ExportNamedDeclaration' ||
      statement.type === 'ExportDefaultDeclaration') &&
    statement.declaration?.type === 'ClassDeclaration'
  ) {
    return statement.declaration;
  }
  return null;
}

function isInsideDecorator(node) {
  let current = node;
  while (current) {
    if (current.type === 'Decorator') return true;
    current = current.parent;
  }
  return false;
}

function hasMatchingDecorator(classNode, allowedDecorators) {
  if (!classNode.decorators?.length) return false;
  return classNode.decorators.some((decorator) => {
    const expr = decorator.expression;
    const name =
      expr.type === 'CallExpression' && expr.callee.type === 'Identifier'
        ? expr.callee.name
        : expr.type === 'Identifier'
          ? expr.name
          : null;
    return name !== null && allowedDecorators.has(name);
  });
}

function getNodeNames(node) {
  if (node.type === 'FunctionDeclaration') {
    return node.id ? [node.id.name] : [];
  }
  return node.declarations
    .map((decl) => (decl.id.type === 'Identifier' ? decl.id.name : null))
    .filter(Boolean);
}

export const noTopLevelClassHelpers = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow non-exported top-level variables and functions in files containing a class.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          allowInDecorators: { type: 'boolean' },
          onlyDecoratedClasses: { type: 'boolean' },
          decorators: {
            type: 'array',
            items: { type: 'string' },
          },
          ignorePattern: { type: 'string' },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      noTopLevelVariable:
        'Move "{{ name }}" inside the class (e.g. as a `private readonly` or `#` field) instead of declaring it at module scope.',
      noTopLevelFunction:
        'Move function "{{ name }}" inside the class (e.g. as a `private` or `#` method) instead of declaring it at module scope.',
    },
  },
  create(context) {
    const options = context.options[0] ?? {};
    const allowInDecorators = options.allowInDecorators ?? true;
    const onlyDecoratedClasses = options.onlyDecoratedClasses ?? true;
    const allowedDecorators = new Set(options.decorators ?? DEFAULT_DECORATORS);
    const ignoreRegex = options.ignorePattern ? new RegExp(options.ignorePattern) : null;
    const sourceCode = context.sourceCode;

    function isUsedInDecorator(node) {
      return sourceCode
        .getDeclaredVariables(node)
        .some((variable) =>
          variable.references.some((ref) => isInsideDecorator(ref.identifier))
        );
    }

    return {
      Program(program) {
        let hasTargetClass = false;
        const topLevelHelpers = [];

        for (const statement of program.body) {
          const classNode = unwrapClassDeclaration(statement);
          if (classNode) {
            if (!onlyDecoratedClasses || hasMatchingDecorator(classNode, allowedDecorators)) {
              hasTargetClass = true;
            }
            continue;
          }

          if (
            (statement.type === 'VariableDeclaration' ||
              statement.type === 'FunctionDeclaration') &&
            !statement.declare
          ) {
            topLevelHelpers.push(statement);
          }
        }

        if (!hasTargetClass) return;

        for (const node of topLevelHelpers) {
          if (allowInDecorators && isUsedInDecorator(node)) continue;

          const names = getNodeNames(node);
          if (ignoreRegex && names.length > 0 && names.every((n) => ignoreRegex.test(n))) {
            continue;
          }

          context.report({
            node,
            messageId:
              node.type === 'FunctionDeclaration'
                ? 'noTopLevelFunction'
                : 'noTopLevelVariable',
            data: { name: names.join(', ') || 'declaration' },
          });
        }
      },
    };
  },
};
