import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  model,
  untracked,
  viewChild,
} from '@angular/core';

import type { DrawerSide, DrawerSize, GestureCallbacks } from './drawer.types';
import { DrawerGesture } from './drawer-gesture';

/**
 * ZenDrawer is a reusable drawer component imported from `@ng-zen/cli` and
 * built on the native HTML `<dialog>` element.
 */
@Component({
  selector: 'zen-drawer',
  templateUrl: './drawer.html',
  styleUrl: './drawer.scss',
  host: {
    '(click)': 'onBackdropClick($event)',
  },
})
export class ZenDrawer {
  readonly open = model<boolean>(false);
  readonly side = input<DrawerSide>('right');
  readonly size = input<DrawerSize>('md');
  readonly closeOnEscape = input(true);
  readonly backdrop = input(true);
  readonly swipeHandle = input(false);
  readonly handleOnly = input(false);
  readonly scaleBackground = input(false);

  protected readonly isVertical = computed(() => this.side() === 'top' || this.side() === 'bottom');
  protected readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('drawerDialog');

  readonly #gesture = new DrawerGesture();
  readonly #destroyRef = inject(DestroyRef);

  #backdropMouseDown = false;
  #wasDragging = false;
  #isClosing = false;
  #closeTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.#destroyRef.onDestroy(() => {
      if (this.#closeTimeout) {
        clearTimeout(this.#closeTimeout);
        this.#closeTimeout = null;
      }
      if (this.scaleBackground()) {
        document.body.classList.remove('zen-drawer-open');
      }
    });

    effect(() => {
      const isOpen = this.open();
      const dialog = this.dialogRef();
      const shouldScale = this.scaleBackground();

      untracked(() => {
        if (!dialog) return;

        const element = dialog.nativeElement;

        if (isOpen) {
          this.#cancelClosing(element);

          if (!element.open) {
            if (typeof element.showModal === 'function') {
              element.showModal();
            } else {
              element.setAttribute('open', '');
            }
          }
          element.style.removeProperty('--zen-drawer-drag');
          element.style.removeProperty('--zen-drawer-width');

          if (shouldScale) {
            document.body.classList.add('zen-drawer-open');
          }
        } else if (element.open && !this.#isClosing) {
          this.#animateAndClose(element, shouldScale);
        }
      });
    });
  }

  close(): void {
    this.open.set(false);
  }

  protected cancel(event: Event): void {
    event.preventDefault();
    if (this.closeOnEscape()) {
      this.close();
    }
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (!this.backdrop()) return;

    if (this.#wasDragging) {
      this.#wasDragging = false;
      this.#backdropMouseDown = false;
      return;
    }

    if (!this.#backdropMouseDown) return;
    this.#backdropMouseDown = false;

    const dialog = this.dialogRef()?.nativeElement;
    if (!dialog || event.target !== dialog) return;

    if (this.#isClickOutside(dialog, event)) {
      this.close();
    }
  }

  protected pointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;

    this.#wasDragging = false;
    const dialog = this.dialogRef()?.nativeElement;

    if (dialog && event.target === dialog) {
      this.#backdropMouseDown = this.#isClickOutside(dialog, event);
    } else {
      this.#backdropMouseDown = false;
    }

    if (this.handleOnly() && !(event.target instanceof Element && event.target.closest('.zen-drawer-swipe-handle'))) {
      return;
    }

    if (dialog) {
      this.#gesture.pointerDown(event, this.side(), this.#gestureCallbacks(dialog));
    }
  }

  protected pointerMove(event: PointerEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (!dialog) return;

    this.#gesture.pointerMove(event, this.side(), this.#gestureCallbacks(dialog));
    if (this.#gesture.isLocked) {
      this.#wasDragging = true;
    }
  }

  protected pointerUp(event: PointerEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (!dialog) return;

    this.#gesture.pointerUp(event.pointerId, this.side(), this.#gestureCallbacks(dialog));
  }

  protected pointerCancel(event: PointerEvent): void {
    this.#wasDragging = false;
    this.#backdropMouseDown = false;
    const dialog = this.dialogRef()?.nativeElement;
    if (!dialog) return;

    this.#gesture.pointerCancel(event.pointerId, this.side(), this.#gestureCallbacks(dialog));
  }

  #animateAndClose(element: HTMLDialogElement, shouldScale: boolean): void {
    this.#isClosing = true;

    if (shouldScale) {
      document.body.classList.remove('zen-drawer-open');
    }

    element.removeAttribute('data-swiping');
    element.setAttribute('data-closing', 'true');
    element.style.removeProperty('--zen-drawer-drag');

    const handleTransitionEnd = (event: TransitionEvent): void => {
      if (event.target === element && (event.propertyName === 'transform' || event.propertyName === 'opacity')) {
        element.removeEventListener('transitionend', handleTransitionEnd);
        this.#finalizeClose(element);
      }
    };

    element.addEventListener('transitionend', handleTransitionEnd);

    this.#closeTimeout = setTimeout(() => {
      element.removeEventListener('transitionend', handleTransitionEnd);
      this.#finalizeClose(element);
    }, 350);
  }

  #finalizeClose(element: HTMLDialogElement): void {
    if (this.#closeTimeout) {
      clearTimeout(this.#closeTimeout);
      this.#closeTimeout = null;
    }
    element.removeAttribute('data-closing');
    if (element.open) {
      if (typeof element.close === 'function') {
        element.close();
      } else {
        element.removeAttribute('open');
      }
    }
    this.#isClosing = false;
  }

  #cancelClosing(element: HTMLDialogElement): void {
    if (this.#closeTimeout) {
      clearTimeout(this.#closeTimeout);
      this.#closeTimeout = null;
    }
    this.#isClosing = false;
    element.removeAttribute('data-closing');
  }

  #isClickOutside(dialog: HTMLDialogElement, event: MouseEvent): boolean {
    const rect = dialog.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0
      ? event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
      : true;
  }

  #gestureCallbacks(el: HTMLDialogElement): GestureCallbacks {
    const vertical = this.isVertical();

    return {
      onOpenChange: (open: boolean): void => this.open.set(open),
      setDragStyle: (cssVar: string, value: string): void => el.style.setProperty(cssVar, value),
      removeDragStyle: (cssVar: string): void => {
        el.style.removeProperty(cssVar);
      },
      getDimension: (): number => (vertical ? el.offsetHeight : el.offsetWidth),
      setPointerCapture: (id: number): void => el.setPointerCapture(id),
      setAttribute: (name: string, value: string): void => el.setAttribute(name, value),
      removeAttribute: (name: string): void => el.removeAttribute(name),
      setOverscrollStyle: (sizePx: number): void => {
        const prop = vertical ? 'height' : 'width';
        el.style.setProperty(prop, `${sizePx}px`);
      },
      removeOverscrollStyle: (): void => {
        el.style.removeProperty('width');
        el.style.removeProperty('height');
      },
    };
  }
}
