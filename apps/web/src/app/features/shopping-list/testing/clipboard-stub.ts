import { vi } from 'vitest';

export interface ClipboardStub {
  readonly writeText: ReturnType<typeof vi.fn>;
  restore(): void;
}

/**
 * Stubs `navigator.clipboard.writeText`; callers must `restore()` (typically in `afterEach`)
 * because the shared jsdom environment leaks between spec files.
 */
export function stubClipboard(): ClipboardStub {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return {
    writeText,
    restore(): void {
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else Reflect.deleteProperty(navigator, 'clipboard');
    },
  };
}
