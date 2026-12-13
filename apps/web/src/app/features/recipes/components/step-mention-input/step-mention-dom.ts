import {
  formatStepMentionDisplayText,
  formatStepMentionQuantity,
  formatStepMentionToken,
  parseStepInstructionSegments,
  type StepMentionIngredientInput,
} from '@kajet/nutrition-engine';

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
  const validQty = quantity !== null && quantity > 0 ? quantity : null;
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
  const mentionEl = target.closest('.step-mention-token');
  if (!(mentionEl instanceof HTMLElement) || !root.contains(mentionEl)) return null;
  const tokens = Array.from(root.querySelectorAll('.step-mention-token'));
  const occurrenceIndex = tokens.indexOf(mentionEl);
  if (occurrenceIndex < 0) return null;

  const rawQtyStr = mentionEl.dataset['mentionQty'];
  const parsedQty = rawQtyStr ? Number(rawQtyStr) : null;
  return {
    occurrenceIndex,
    element: mentionEl,
    ingredientId: mentionEl.dataset['mentionId'] ?? '',
    quantity: parsedQty !== null && Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : null,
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
  const target = root.querySelectorAll('.step-mention-token').item(occurrenceIndex);
  if (!(target instanceof HTMLElement)) return false;
  target.replaceWith(createMentionSpan(ingredient, ingredientId, quantity, fallbackName));
  return true;
}

export function removeMentionTokenAt(root: HTMLElement, occurrenceIndex: number): boolean {
  const target = root.querySelectorAll('.step-mention-token').item(occurrenceIndex);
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
  const segments = parseStepInstructionSegments(value, ingredients, 1, fallbackName);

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

function serializeChildList(nodes: NodeListOf<ChildNode> | readonly ChildNode[]): string {
  let out = '';
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!node) continue;
    if (node.nodeType === Node.TEXT_NODE) {
      out += (node.textContent ?? '').replaceAll('\u00A0', ' ');
    } else if (node instanceof HTMLElement) {
      const mentionId = node.dataset['mentionId'];
      if (mentionId) {
        const rawQty = node.dataset['mentionQty'];
        const qty = rawQty ? Number(rawQty) : null;
        out += formatStepMentionToken(mentionId, qty);
      } else if (node.tagName === 'BR') {
        const isTrailingEmptyBr = i === nodes.length - 1 && out.length === 0;
        if (!isTrailingEmptyBr) out += '\n';
      } else if (node.tagName === 'DIV' || node.tagName === 'P') {
        if (out.length > 0 && !out.endsWith('\n')) out += '\n';
        out += serializeChildList(node.childNodes);
      } else {
        out += serializeChildList(node.childNodes);
      }
    }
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
    const prev = startContainer.previousSibling;
    if (prev instanceof HTMLElement && prev.dataset['mentionId']) {
      return prev;
    }
  }

  if (startContainer.nodeType === Node.ELEMENT_NODE && startOffset > 0) {
    const prev = startContainer.childNodes[startOffset - 1];
    if (prev instanceof HTMLElement && prev.dataset['mentionId']) {
      return prev;
    }
  }

  return null;
}
