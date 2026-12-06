import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  DestroyRef,
  ElementRef,
  inject,
  input,
  model,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';

import { ZenDetailsHint, type ZenDetailsHintContext } from './details-hint';

/**
 * Accessible disclosure widget backed by the native HTML `<details>` and `<summary>` elements.
 */
@Component({
  selector: 'zen-details',
  imports: [NgTemplateOutlet],
  templateUrl: './details.html',
  styleUrl: './details.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-open]': 'open() && !isClosing() ? "" : null',
    '[attr.data-closing]': 'isClosing() ? "" : null',
  },
})
export class ZenDetails {
  readonly header = input<string>('');
  readonly name = input<string | undefined>(undefined);
  readonly show = input<string>('Show');
  readonly hide = input<string>('Hide');
  readonly open = model(false);
  readonly isClosing = signal(false);
  readonly hintTemplate = input<TemplateRef<ZenDetailsHintContext> | null>(null);

  protected readonly detailsRef = viewChild<ElementRef<HTMLDetailsElement>>('details');
  protected readonly wrapperRef = viewChild<ElementRef<HTMLElement>>('wrapper');
  protected readonly hintDirective = contentChild(ZenDetailsHint);

  protected readonly effectiveHintTemplate = computed(
    () => this.hintTemplate() ?? this.hintDirective()?.templateRef ?? null
  );

  readonly #destroyRef = inject(DestroyRef);
  #closeTimeout: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.#destroyRef.onDestroy(() => {
      this.#clearCloseTimeout();
    });
  }

  readonly toggle = (): void => {
    if (this.open()) {
      this.close();
    } else {
      this.#openDetails();
    }
  };

  close(): void {
    if (!this.open() || this.isClosing()) return;

    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
      this.#finishClose();
      return;
    }

    this.isClosing.set(true);

    const wrapper = this.wrapperRef()?.nativeElement;
    if (
      wrapper &&
      (window.getComputedStyle(wrapper).animationName === 'none' ||
        window.getComputedStyle(wrapper).animationName === '')
    ) {
      this.#finishClose();
      return;
    }

    this.#closeTimeout = setTimeout(() => {
      if (this.isClosing()) {
        this.#finishClose();
      }
    }, 250);
  }

  protected onSummaryClick(event: MouseEvent): void {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target !== event.currentTarget &&
      target.closest('button, a, input, select, textarea')
    ) {
      return;
    }

    if (this.open()) {
      event.preventDefault();
      if (this.isClosing()) {
        this.#clearCloseTimeout();
        this.isClosing.set(false);
      } else {
        this.close();
      }
    }
  }

  protected onToggle(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLDetailsElement)) return;
    if (!target.open && this.isClosing()) return;
    if (target.open !== this.open()) {
      this.open.set(target.open);
    }
  }

  protected onAnimationEnd(event: AnimationEvent): void {
    if (event.animationName === 'zen-details-collapse' && this.isClosing()) {
      this.#finishClose();
    }
  }

  #openDetails(): void {
    const details = this.detailsRef()?.nativeElement;
    if (details) {
      details.open = true;
    }
    this.open.set(true);
  }

  #finishClose(): void {
    this.#clearCloseTimeout();
    const details = this.detailsRef()?.nativeElement;
    if (details) {
      details.open = false;
    }
    this.isClosing.set(false);
    this.open.set(false);
  }

  #clearCloseTimeout(): void {
    if (this.#closeTimeout) {
      clearTimeout(this.#closeTimeout);
      this.#closeTimeout = null;
    }
  }
}
