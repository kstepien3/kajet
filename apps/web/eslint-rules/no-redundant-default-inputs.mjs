import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const NO_DEFAULT = Symbol('no-default');
const AMBIGUOUS = Symbol('ambiguous');
const CACHE_TTL_MS = 2000;

const fileCache = new Map();
const indexCache = new Map();

function resolveDefaultRoot(filename, cwd) {
  if (filename && filename !== '<input>') {
    let dir = path.dirname(path.resolve(filename));
    while (true) {
      if (path.basename(dir) === 'src') return dir;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return cwd;
}

function getAngularImports(sf) {
  const componentDecorators = new Set();
  const inputDecorators = new Set();
  const inputFunctions = new Set();

  for (const stmt of sf.statements) {
    if (
      !ts.isImportDeclaration(stmt) ||
      !ts.isStringLiteral(stmt.moduleSpecifier) ||
      stmt.moduleSpecifier.text !== '@angular/core'
    ) {
      continue;
    }

    const bindings = stmt.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;

    for (const spec of bindings.elements) {
      const imported = (spec.propertyName ?? spec.name).text;
      const local = spec.name.text;
      if (imported === 'Component' || imported === 'Directive') {
        componentDecorators.add(local);
      } else if (imported === 'Input') {
        inputDecorators.add(local);
      } else if (imported === 'input') {
        inputFunctions.add(local);
      }
    }
  }

  return { componentDecorators, inputDecorators, inputFunctions };
}

function extractPrimitiveLiteral(expr) {
  if (!expr) return NO_DEFAULT;
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text;
  }
  if (ts.isNumericLiteral(expr)) {
    return Number(expr.text);
  }
  if (
    ts.isPrefixUnaryExpression(expr) &&
    expr.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(expr.operand)
  ) {
    return -Number(expr.operand.text);
  }
  if (expr.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (expr.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (expr.kind === ts.SyntaxKind.NullKeyword) return null;
  return NO_DEFAULT;
}

function getPropertyName(nameNode) {
  if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode)) {
    return nameNode.text;
  }
  return null;
}

function getObjectStringProp(objExpr, propName) {
  if (!objExpr || !ts.isObjectLiteralExpression(objExpr)) return null;
  for (const prop of objExpr.properties) {
    if (
      ts.isPropertyAssignment(prop) &&
      getPropertyName(prop.name) === propName &&
      (ts.isStringLiteral(prop.initializer) || ts.isNoSubstitutionTemplateLiteral(prop.initializer))
    ) {
      return prop.initializer.text;
    }
  }
  return null;
}

function getDecoratorCall(node, names) {
  if (names.size === 0 || !ts.canHaveDecorators(node)) return null;
  for (const decorator of ts.getDecorators(node) ?? []) {
    const expr = decorator.expression;
    if (ts.isCallExpression(expr) && ts.isIdentifier(expr.expression) && names.has(expr.expression.text)) {
      return expr;
    }
  }
  return null;
}

function parseSimpleSelector(raw) {
  const selector = raw.trim();
  if (!selector || /[\s:>~+.#=]/.test(selector)) return null;
  const attrs = [...selector.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]);
  const tag = selector.replace(/\[[^\]]+\]/g, '').trim() || null;
  if (!tag && attrs.length === 0) return null;
  return { raw: selector, tag, attrs };
}

function parseComponentFile(filePath, content) {
  if (!content.includes('@angular/core') || (!content.includes('@Component') && !content.includes('@Directive'))) {
    return [];
  }

  const sf = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
  const { componentDecorators, inputDecorators, inputFunctions } = getAngularImports(sf);
  if (componentDecorators.size === 0) return [];

  const records = [];

  for (const stmt of sf.statements) {
    if (!ts.isClassDeclaration(stmt)) continue;

    const compDecorator = getDecoratorCall(stmt, componentDecorators);
    if (!compDecorator) continue;

    const selectorText = getObjectStringProp(compDecorator.arguments[0], 'selector');
    if (!selectorText) continue;

    const defaults = new Map();

    for (const member of stmt.members) {
      if (!ts.isPropertyDeclaration(member)) continue;
      const propName = getPropertyName(member.name);
      if (!propName) continue;

      if (
        inputFunctions.size > 0 &&
        member.initializer &&
        ts.isCallExpression(member.initializer) &&
        ts.isIdentifier(member.initializer.expression) &&
        inputFunctions.has(member.initializer.expression.text)
      ) {
        const defaultVal = extractPrimitiveLiteral(member.initializer.arguments[0]);
        if (defaultVal !== NO_DEFAULT) {
          const alias = getObjectStringProp(member.initializer.arguments[1], 'alias');
          defaults.set(alias ?? propName, defaultVal);
        }
        continue;
      }

      const inputDec = getDecoratorCall(member, inputDecorators);
      if (inputDec) {
        const defaultVal = extractPrimitiveLiteral(member.initializer);
        if (defaultVal !== NO_DEFAULT) {
          const firstArg = inputDec.arguments[0];
          const alias =
            firstArg && ts.isStringLiteral(firstArg) ? firstArg.text : getObjectStringProp(firstArg, 'alias');
          defaults.set(alias ?? propName, defaultVal);
        }
      }
    }

    if (defaults.size === 0) continue;

    for (const part of selectorText.split(',')) {
      const parsed = parseSimpleSelector(part);
      if (parsed) {
        records.push({ selector: parsed, defaults });
      }
    }
  }

  return records;
}

function walkTsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      walkTsFiles(full, out);
    } else if (
      entry.name.endsWith('.ts') &&
      !entry.name.endsWith('.spec.ts') &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.types.ts') &&
      !entry.name.endsWith('.d.ts')
    ) {
      out.push(full);
    }
  }
  return out;
}

function getDefaultsIndex(roots) {
  const key = roots.join('|');
  const cached = indexCache.get(key);
  const now = Date.now();
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.entries;
  }

  const files = roots.flatMap(root => walkTsFiles(root));
  const seen = new Set(files);
  let dirty = !cached;

  for (const file of files) {
    let mtimeMs;
    try {
      mtimeMs = fs.statSync(file).mtimeMs;
    } catch {
      continue;
    }

    const prev = fileCache.get(file);
    if (!prev || prev.mtimeMs !== mtimeMs) {
      const content = fs.readFileSync(file, 'utf8');
      fileCache.set(file, { mtimeMs, records: parseComponentFile(file, content) });
      dirty = true;
    }
  }

  for (const cachedFile of fileCache.keys()) {
    if (!seen.has(cachedFile)) {
      fileCache.delete(cachedFile);
      dirty = true;
    }
  }

  if (!dirty && cached) {
    cached.timestamp = now;
    return cached.entries;
  }

  const merged = new Map();
  for (const file of files) {
    const entry = fileCache.get(file);
    if (!entry) continue;
    for (const { selector, defaults } of entry.records) {
      if (!merged.has(selector.raw)) {
        merged.set(selector.raw, { selector, defaults: new Map() });
      }
      const target = merged.get(selector.raw).defaults;
      for (const [name, val] of defaults) {
        if (!target.has(name)) {
          target.set(name, val);
        } else if (target.get(name) !== val) {
          target.set(name, AMBIGUOUS);
        }
      }
    }
  }

  const entries = [...merged.values()];
  indexCache.set(key, { timestamp: now, entries });
  return entries;
}

function matchesElement(node, selector) {
  if (selector.tag && node.name !== selector.tag) return false;
  if (selector.attrs.length === 0) return true;

  const present = new Set([...(node.attributes ?? []).map(a => a.name), ...(node.inputs ?? []).map(i => i.name)]);
  return selector.attrs.every(attr => present.has(attr));
}

export const noRedundantDefaultInputs = {
  meta: {
    type: 'suggestion',
    fixable: 'code',
    docs: {
      description:
        'Warn when an Angular template explicitly passes an input value equal to its component/directive default.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          roots: {
            type: 'array',
            items: { type: 'string' },
          },
          ignoreInputs: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      redundantDefault:
        'Input "{{ name }}" on "{{ selector }}" already defaults to {{ value }}. Remove the redundant attribute.',
    },
  },
  create(context) {
    const options = context.options[0] ?? {};
    const roots = options.roots?.length
      ? options.roots.map(r => path.resolve(context.cwd, r))
      : [resolveDefaultRoot(context.filename, context.cwd)];
    const ignoreInputs = new Set(options.ignoreInputs ?? []);
    const entries = getDefaultsIndex(roots);
    const parserServices = context.sourceCode.parserServices;

    const getLoc = node =>
      parserServices?.convertNodeSourceSpanToLoc
        ? parserServices.convertNodeSourceSpanToLoc(node.sourceSpan)
        : node.loc;

    const text = context.sourceCode.text;

    const createRemover = targetNode => fixer => {
      const start = targetNode.sourceSpan?.start?.offset;
      const end = targetNode.sourceSpan?.end?.offset;
      if (typeof start !== 'number' || typeof end !== 'number') return null;

      let leadStart = start;
      while (leadStart > 0 && (text[leadStart - 1] === ' ' || text[leadStart - 1] === '\t')) {
        leadStart--;
      }

      const isAtLineStart = leadStart === 0 || text[leadStart - 1] === '\n';

      if (isAtLineStart) {
        let trailEnd = end;
        while (trailEnd < text.length && (text[trailEnd] === ' ' || text[trailEnd] === '\t')) {
          trailEnd++;
        }

        // The attribute owns its whole line: remove the preceding newline and
        // indentation too, so no blank line is left behind in multiline tags.
        if (trailEnd < text.length && (text[trailEnd] === '\n' || text[trailEnd] === '\r')) {
          let removeStart = leadStart;
          if (removeStart > 0 && text[removeStart - 1] === '\n') {
            removeStart--;
            if (removeStart > 0 && text[removeStart - 1] === '\r') removeStart--;
          }
          return fixer.removeRange([removeStart, end]);
        }

        // Further attributes follow on the same line: keep the indentation,
        // remove the attribute and the whitespace after it.
        return fixer.removeRange([start, trailEnd]);
      }

      // The attribute is not first in its line: remove the preceding spaces/tabs
      // along with the attribute itself.
      return fixer.removeRange([leadStart, end]);
    };

    return {
      Element(node) {
        for (const { selector, defaults } of entries) {
          if (!matchesElement(node, selector)) continue;

          for (const attr of node.attributes ?? []) {
            if (ignoreInputs.has(attr.name) || !defaults.has(attr.name)) continue;
            const defaultVal = defaults.get(attr.name);
            if (defaultVal === AMBIGUOUS) continue;

            if (typeof defaultVal === 'string' && attr.value === defaultVal) {
              context.report({
                loc: getLoc(attr),
                fix: createRemover(attr),
                messageId: 'redundantDefault',
                data: {
                  name: attr.name,
                  selector: selector.raw,
                  value: JSON.stringify(defaultVal),
                },
              });
            }
          }

          for (const input of node.inputs ?? []) {
            if (ignoreInputs.has(input.name) || !defaults.has(input.name)) continue;
            const defaultVal = defaults.get(input.name);
            if (defaultVal === AMBIGUOUS) continue;

            const ast = input.value?.ast;
            if (ast?.type === 'LiteralPrimitive' && ast.value === defaultVal) {
              context.report({
                loc: getLoc(input),
                fix: createRemover(input),
                messageId: 'redundantDefault',
                data: {
                  name: input.name,
                  selector: selector.raw,
                  value: JSON.stringify(defaultVal),
                },
              });
            }
          }
        }
      },
    };
  },
};
