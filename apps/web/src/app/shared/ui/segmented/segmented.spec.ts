import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenSegmented } from './segmented';
import { ZenSegmentedItem } from './segmented-item';

describe('ZenSegmented and ZenSegmentedItem', () => {
  async function setup(options?: { columns?: 2 | 3 }) {
    @Component({
      template: `
        <zen-segmented [columns]="columns()">
          <button type="button" zen-segmented-item [active]="selected() === 'a'" (click)="selected.set('a')">
            Option A
          </button>
          <button type="button" zen-segmented-item [active]="selected() === 'b'" (click)="selected.set('b')">
            Option B
          </button>
        </zen-segmented>
      `,
      imports: [ZenSegmented, ZenSegmentedItem],
    })
    class HostComponent {
      readonly columns = signal<2 | 3>(options?.columns ?? 2);
      readonly selected = signal<'a' | 'b'>('a');
    }

    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();

    const segmented = fixture.nativeElement.querySelector('zen-segmented') as HTMLElement;
    const items = fixture.nativeElement.querySelectorAll('button[zen-segmented-item]') as NodeListOf<HTMLButtonElement>;

    return { fixture, segmented, items };
  }

  it('should bind column attributes and toggle active state across items', async () => {
    const { fixture, segmented, items } = await setup({ columns: 2 });

    expect(segmented.getAttribute('data-columns')).toBe('2');
    expect(items[0].getAttribute('type')).toBe('button');
    expect(items[0].hasAttribute('data-active')).toBe(true);
    expect(items[1].hasAttribute('data-active')).toBe(false);

    items[1].click();
    await fixture.whenStable();

    expect(items[0].hasAttribute('data-active')).toBe(false);
    expect(items[1].hasAttribute('data-active')).toBe(true);
  });
});
