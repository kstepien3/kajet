import { vi } from 'vitest';

import type { GestureCallbacks } from './drawer.types';
import { DrawerGesture } from './drawer-gesture';

const DRAWER_WIDTH = 384;

function mockCb(): GestureCallbacks & { el: { style: Record<string, string> } } {
  const el = { style: {} as Record<string, string> };

  return {
    el,
    onOpenChange: vi.fn(),
    setDragStyle: vi.fn((cssVar: string, value: string) => {
      el.style[cssVar] = value;
    }),
    removeDragStyle: vi.fn((cssVar: string) => {
      delete el.style[cssVar];
    }),
    getDimension: vi.fn(() => DRAWER_WIDTH),
    setPointerCapture: vi.fn(),
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    setOverscrollStyle: vi.fn((sizePx: number) => {
      el.style['width'] = `${sizePx}px`;
    }),
    removeOverscrollStyle: vi.fn(() => {
      delete el.style['width'];
    }),
  };
}

function down(g: DrawerGesture, x: number, cb: GestureCallbacks): void {
  g.pointerDown({ clientX: x, clientY: 200, pointerId: 1, button: 0 } as PointerEvent, 'right', cb);
}

function move(g: DrawerGesture, x: number, cb: GestureCallbacks): void {
  g.pointerMove({ clientX: x, clientY: 200 } as PointerEvent, 'right', cb);
}

function up(g: DrawerGesture, cb: GestureCallbacks): void {
  g.pointerUp(1, 'right', cb);
}

describe('DrawerGesture', () => {
  it('should extend width rather than translate during overscroll', () => {
    const g = new DrawerGesture();
    const cb = mockCb();

    down(g, 500, cb);
    move(g, 400, cb);

    expect(cb.el.style['width']).toBeTruthy();
    expect(cb.el.style['--zen-drawer-drag']).toBeUndefined();
  });

  it('should reverse overscroll smoothly and translate 1:1 toward close', () => {
    const g = new DrawerGesture();
    const cb = mockCb();

    down(g, 500, cb);
    move(g, 400, cb);
    const w1 = parseFloat(cb.el.style['width'] ?? '0');
    expect(w1).toBeGreaterThan(DRAWER_WIDTH);

    move(g, 480, cb);
    const w2 = parseFloat(cb.el.style['width'] ?? '0');
    expect(w2).toBeLessThanOrEqual(w1);

    move(g, 530, cb);
    expect(cb.el.style['width']).toBeUndefined();
    const pct = parseFloat(cb.el.style['--zen-drawer-drag'] ?? '0');
    expect(pct).toBeCloseTo((30 / DRAWER_WIDTH) * 100, 2);
  });

  it('should stay open when released during overscroll', () => {
    const g = new DrawerGesture();
    const cb = mockCb();

    down(g, 500, cb);
    move(g, 400, cb);
    up(g, cb);

    expect(cb.onOpenChange).not.toHaveBeenCalled();
    expect(cb.el.style['width']).toBeUndefined();
    expect(cb.el.style['--zen-drawer-drag']).toBeUndefined();
  });
});
