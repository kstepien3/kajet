import {
  formatStepMentionDisplayText,
  formatStepMentionQuantity,
  formatStepMentionToken,
  parseMentionQuantity,
  parseStepTextSegments,
  type StepMentionIngredientInput,
} from '@kajet/nutrition-engine';

/** CSS selector for rendered mention tokens; shared by every DOM query in this module. */
const MENTION_TOKEN_SELECTOR = '.step-mention-token';

export interface CaretMentionMatch {
  readonly query: string;
  readonly range: Range;
}

export function createMentionSpan(
  ingredient: StepMentionIngredientInput | undefined,
  ingredientId: string,
  quantity: number | null,
  fallbackName: string
): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'step-mention-token';
  span.contentEditable = 'false';
  span.tabIndex = 0;
  span.setAttribute('role', 'button');
  span.dataset['testid'] = 'step-mention-token';
  span.dataset['mentionId'] = ingredientId;
  const validQty = parseMentionQuantity(quantity);
  span.dataset['mentionQty'] = validQty !== null ? formatStepMentionQuantity(validQty) : '';

  const name = ingredient?.name ?? fallbackName;
  const unitLabel = ingredient ? (ingredient.unitLabel ?? ingredient.unit) : undefined;
  span.textContent = `@${formatStepMentionDisplayText(name, validQty, unitLabel)}`;

  return span;
}

export interface MentionTokenTarget {
  readonly occurrenceIndex: number;
  readonly element: HTMLElement;
  readonly ingredientId: string;
  readonly quantity: number | null;
}

export function getMentionTokenTarget(root: HTMLElement, target: HTMLElement): MentionTokenTarget | null {
  const mentionEl = target.closest(MENTION_TOKEN_SELECTOR);
  if (!(mentionEl instanceof HTMLElement) || !root.contains(mentionEl)) return null;
  const tokens = Array.from(root.querySelectorAll(MENTION_TOKEN_SELECTOR));
  const occurrenceIndex = tokens.indexOf(mentionEl);
  if (occurrenceIndex < 0) return null;

  return {
    occurrenceIndex,
    element: mentionEl,
    ingredientId: mentionEl.dataset['mentionId'] ?? '',
    quantity: parseMentionQuantity(mentionEl.dataset['mentionQty']),
  };
}

export function updateMentionTokenQuantity(
  root: HTMLElement,
  occurrenceIndex: number,
  ingredient: StepMentionIngredientInput | undefined,
  ingredientId: string,
  quantity: number | null,
  fallbackName: string
): boolean {
  const target = root.querySelectorAll(MENTION_TOKEN_SELECTOR).item(occurrenceIndex);
  if (!(target instanceof HTMLElement)) return false;
  target.replaceWith(createMentionSpan(ingredient, ingredientId, quantity, fallbackName));
  return true;
}

export function removeMentionTokenAt(root: HTMLElement, occurrenceIndex: number): boolean {
  const target = root.querySelectorAll(MENTION_TOKEN_SELECTOR).item(occurrenceIndex);
  if (!(target instanceof HTMLElement)) return false;
  target.remove();
  return true;
}

export function renderMentionDom(
  root: HTMLElement,
  value: string,
  ingredients: readonly StepMentionIngredientInput[],
  fallbackName: string
): void {
  const fragment = document.createDocumentFragment();
  const byId = new Map(ingredients.map(ing => [ing.id, ing]));
  const segments = parseStepTextSegments(value, ingredients, 1, fallbackName);

  for (const segment of segments) {
    if (segment.kind === 'text') {
      const lines = segment.text.split('\n');
      lines.forEach((line, idx) => {
        if (idx > 0) fragment.appendChild(document.createElement('br'));
        if (line.length > 0) fragment.appendChild(document.createTextNode(line));
      });
    } else {
      const span = createMentionSpan(
        byId.get(segment.ingredientId),
        segment.ingredientId,
        segment.rawQuantity,
        fallbackName
      );
      fragment.appendChild(span);
    }
  }

  root.replaceChildren(fragment);
}

/** Serializes one mention token element, or `null` when the element carries no mention. */
function serializeMentionElement(node: HTMLElement): string | null {
  const mentionId = node.dataset['mentionId'];
  if (!mentionId) return null;
  const rawQty = node.dataset['mentionQty'];
  const qty = rawQty ? Number(rawQty) : null;
  return formatStepMentionToken(mentionId, qty);
}

/**
 * Appends one child node's serialization to `out`: text nodes contribute their (nbsp-normalized)
 * text, mention tokens their `@name qty` form, `<br>` a newline (unless it is a trailing empty
 * one), and block/inline elements recurse into their child lists.
 */
function serializeChildNode(node: ChildNode, out: string, isLast: boolean): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return out + (node.textContent ?? '').replaceAll('\u00A0', ' ');
  }
  if (!(node instanceof HTMLElement)) return out;

  const mentionToken = serializeMentionElement(node);
  if (mentionToken !== null) return out + mentionToken;

  if (node.tagName === 'BR') {
    return isLast && out.length === 0 ? out : out + '\n';
  }

  const nested = serializeChildList(node.childNodes);
  if (node.tagName === 'DIV' || node.tagName === 'P') {
    return out.length > 0 && !out.endsWith('\n') ? out + '\n' + nested : out + nested;
  }
  return out + nested;
}

function serializeChildList(nodes: NodeListOf<ChildNode> | readonly ChildNode[]): string {
  let out = '';
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!node) continue;
    out = serializeChildNode(node, out, i === nodes.length - 1);
  }
  return out;
}

export function serializeMentionDom(root: HTMLElement): string {
  return serializeChildList(root.childNodes).replace(/\n+$/, match => (match.length > 1 ? '\n' : ''));
}

export function detectMentionQueryAtCaret(root: HTMLElement): CaretMentionMatch | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const caretRange = selection.getRangeAt(0);
  if (!caretRange.collapsed || !root.contains(caretRange.startContainer)) return null;

  const container = caretRange.startContainer;
  if (container.nodeType !== Node.TEXT_NODE) return null;

  const textBefore = (container.textContent ?? '').slice(0, caretRange.startOffset);
  const match = /(?:^|\s)@([^\s@]*)$/.exec(textBefore);
  if (!match) return null;

  const query = match[1] ?? '';
  const atIndex = textBefore.length - query.length - 1;
  const replaceRange = document.createRange();
  replaceRange.setStart(container, atIndex);
  replaceRange.setEnd(container, caretRange.startOffset);
  return { query, range: replaceRange };
}

export function insertMentionSpanInDom(root: HTMLElement, span: HTMLSpanElement, replaceRange?: Range | null): void {
  const selection = window.getSelection();
  const targetRange = replaceRange && root.contains(replaceRange.startContainer) ? replaceRange : null;

  const trailingSpace = document.createTextNode(' ');

  if (targetRange) {
    targetRange.deleteContents();
    targetRange.insertNode(trailingSpace);
    targetRange.insertNode(span);
  } else {
    const serialized = serializeMentionDom(root);
    if (serialized.length > 0 && !/\s$/.test(serialized)) {
      root.appendChild(document.createTextNode(' '));
    }
    root.appendChild(span);
    root.appendChild(trailingSpace);
  }

  if (selection) {
    const afterRange = document.createRange();
    afterRange.setStart(trailingSpace, trailingSpace.length);
    afterRange.collapse(true);
    selection.removeAllRanges();
    selection.addRange(afterRange);
  }
}

/** The sibling node when it is a rendered mention token, otherwise `null`. */
function mentionSiblingOf(node: ChildNode | null): HTMLElement | null {
  return node instanceof HTMLElement && node.dataset['mentionId'] ? node : null;
}

export function findPreviousMentionOnBackspace(root: HTMLElement): HTMLElement | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!range.collapsed || !root.contains(range.startContainer)) return null;

  const { startContainer, startOffset } = range;
  if (startContainer instanceof HTMLElement && startContainer.classList.contains('step-mention-token')) {
    return startContainer;
  }

  if (startContainer.nodeType === Node.TEXT_NODE && startOffset === 0) {
    return mentionSiblingOf(startContainer.previousSibling);
  }

  if (startContainer.nodeType === Node.ELEMENT_NODE && startOffset > 0) {
    return mentionSiblingOf(startContainer.childNodes[startOffset - 1]);
  }

  return null;
}
