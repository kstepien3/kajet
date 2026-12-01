import 'reflect-metadata';

import type { Mock as VitestMock, MockInstance as VitestMockInstance } from 'vitest';

declare global {
  type Mock<T extends (...args: unknown[]) => unknown = (...args: unknown[]) => unknown> = VitestMock<T>;
  type MockInstance<T extends (...args: unknown[]) => unknown = (...args: unknown[]) => unknown> =
    VitestMockInstance<T>;
}
