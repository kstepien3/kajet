import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { ZenDrawer } from './drawer';
import type { DrawerSide, DrawerSize } from './drawer.types';

describe('ZenDrawer', () => {
  @Component({
    template: `
      <zen-drawer
        [backdrop]="backdrop()"
        [closeOnEscape]="closeOnEscape()"
        [handleOnly]="handleOnly()"
        [scaleBackground]="scaleBackground()"
        [side]="side()"
        [size]="size()"
        [swipeHandle]="swipeHandle()"
        [(open)]="isOpen"
      >
        <div drawer-header>Test Drawer</div>
        <p>Drawer content</p>
        <div drawer-footer>Footer text</div>
      </zen-drawer>
    `,
    imports: [ZenDrawer],
  })
  class DrawerTestComponent {
    readonly isOpen = signal(false);
    readonly side = signal<DrawerSide>('right');
    readonly size = signal<DrawerSize>('md');
    readonly closeOnEscape = signal(true);
    readonly swipeHandle = signal(true);
    readonly handleOnly = signal(false);
    readonly scaleBackground = signal(false);
    readonly backdrop = signal(true);
  }

  function getDrawerEl(fixture: ComponentFixture<unknown>): HTMLDialogElement | null {
    return fixture.nativeElement.querySelector('zen-drawer dialog.zen-drawer') as HTMLDialogElement | null;
  }

  async function setup() {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });

    await TestBed.configureTestingModule({
      imports: [DrawerTestComponent],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();

    const fixture = TestBed.createComponent(DrawerTestComponent);
    await fixture.whenStable();
    const drawerEl = getDrawerEl(fixture);
    if (!drawerEl) {
      throw new Error('Expected zen-drawer dialog element');
    }

    return {
      fixture,
      component: fixture.componentInstance,
      drawerEl,
      cleanup: () => {
        document.body.classList.remove('zen-drawer-open');
      },
    };
  }

  it('should create and call showModal and close when open toggles', async () => {
    const { fixture, component, drawerEl, cleanup } = await setup();
    try {
      expect(drawerEl).toBeTruthy();
      expect(drawerEl.showModal).not.toHaveBeenCalled();

      component.isOpen.set(true);
      await fixture.whenStable();
      expect(drawerEl.showModal).toHaveBeenCalledTimes(1);

      component.isOpen.set(false);
      await fixture.whenStable();
      await new Promise(resolve => setTimeout(resolve, 400));
      expect(drawerEl.close).toHaveBeenCalled();
    } finally {
      cleanup();
    }
  });

  it('should project header and footer slots and apply side and size attributes', async () => {
    const { fixture, component, drawerEl, cleanup } = await setup();
    try {
      expect(fixture.nativeElement.querySelector('[drawer-header]')?.textContent).toBe('Test Drawer');
      expect(fixture.nativeElement.querySelector('[drawer-footer]')?.textContent?.trim()).toBe('Footer text');

      component.side.set('left');
      component.size.set('lg');
      await fixture.whenStable();
      expect(drawerEl.getAttribute('data-side')).toBe('left');
      expect(drawerEl.getAttribute('data-size')).toBe('lg');
      expect(drawerEl.getAttribute('data-swipe-direction')).toBe('left');
    } finally {
      cleanup();
    }
  });

  it('should close via close() and backdrop click, and respect closeOnEscape and backdrop flags', async () => {
    const { fixture, component, drawerEl, cleanup } = await setup();
    try {
      component.isOpen.set(true);
      await fixture.whenStable();

      const drawer = fixture.debugElement.query(By.directive(ZenDrawer)).componentInstance;
      drawer.close();
      await fixture.whenStable();
      expect(component.isOpen()).toBe(false);

      component.isOpen.set(true);
      component.closeOnEscape.set(false);
      await fixture.whenStable();
      drawerEl.dispatchEvent(new Event('cancel', { bubbles: true, cancelable: true }));
      await fixture.whenStable();
      expect(component.isOpen()).toBe(true);

      const pdEvent = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
      Object.defineProperty(pdEvent, 'target', { value: drawerEl });
      drawerEl.dispatchEvent(pdEvent);
      const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
      Object.defineProperty(clickEvent, 'target', { value: drawerEl });
      drawerEl.dispatchEvent(clickEvent);
      await fixture.whenStable();
      expect(component.isOpen()).toBe(false);

      component.isOpen.set(true);
      component.backdrop.set(false);
      await fixture.whenStable();
      drawerEl.dispatchEvent(clickEvent);
      await fixture.whenStable();
      expect(component.isOpen()).toBe(true);
    } finally {
      cleanup();
    }
  });
});
