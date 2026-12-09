import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenDetails } from './details';
import { ZenDetailsHint } from './details-hint';

describe('ZenDetails', () => {
  @Component({
    template: `
      <zen-details [header]="header()" [hide]="hideText()" [show]="showText()" [(open)]="isOpen">
        <div class="test-body">Main body content</div>
      </zen-details>

      <zen-details header="Hint Template">
        <ng-template let-open="open" let-toggle="toggle" zenDetailsHint>
          <button class="custom-toggle-btn" type="button" (click)="toggle()">
            {{ open ? 'Expanded' : 'Collapsed' }}
          </button>
        </ng-template>
        <p>Body</p>
      </zen-details>
    `,
    imports: [ZenDetails, ZenDetailsHint],
  })
  class HostComponent {
    readonly header = signal('Section Header');
    readonly showText = signal('Show');
    readonly hideText = signal('Hide');
    readonly isOpen = signal(false);
  }

  async function setup(options?: { showText?: string; hideText?: string; isOpen?: boolean }) {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    const host = fixture.componentInstance;
    if (options?.showText !== undefined) host.showText.set(options.showText);
    if (options?.hideText !== undefined) host.hideText.set(options.hideText);
    if (options?.isOpen !== undefined) host.isOpen.set(options.isOpen);
    await fixture.whenStable();

    const detailsEls = fixture.nativeElement.querySelectorAll('zen-details') as NodeListOf<HTMLElement>;
    return {
      fixture,
      host,
      standardEl: detailsEls[0],
      customEl: detailsEls[1],
    };
  }

  it('should render collapsed by default and update open model when summary toggles', async () => {
    const { fixture, host, standardEl } = await setup({ showText: 'Show', hideText: 'Hide' });
    const details = standardEl.querySelector('details');
    const hint = standardEl.querySelector('.zen-details-hint');
    if (!details || !hint) throw new Error('Expected details and hint elements');

    expect(details.open).toBe(false);
    expect(hint.textContent?.trim()).toBe('Show');

    details.open = true;
    details.dispatchEvent(new Event('toggle'));
    await fixture.whenStable();

    expect(host.isOpen()).toBe(true);
    expect(hint.textContent?.trim()).toBe('Hide');
  });

  it('should support custom zenDetailsHint template with toggle context', async () => {
    const { fixture, customEl } = await setup();
    const toggleBtn = customEl.querySelector<HTMLButtonElement>('.custom-toggle-btn');
    if (!toggleBtn) throw new Error('Expected custom toggle button');

    expect(toggleBtn.textContent?.trim()).toBe('Collapsed');

    toggleBtn.click();
    await fixture.whenStable();

    expect(toggleBtn.textContent?.trim()).toBe('Expanded');
  });
});
