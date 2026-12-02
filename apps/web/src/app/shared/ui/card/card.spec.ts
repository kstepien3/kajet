import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenCard } from './card';

describe('ZenCard', () => {
  @Component({
    template: `
      <zen-card size="lg" variant="outlined">
        <h2 card-title>Household</h2>
        <p card-subtitle>Shared kitchen</p>
        <p class="body-copy">Kowalski Kitchen</p>
        <div card-footer>Owner</div>
      </zen-card>
    `,
    imports: [ZenCard],
    changeDetection: ChangeDetectionStrategy.OnPush,
  })
  class HostComponent {}

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const card = fixture.nativeElement.querySelector('zen-card') as HTMLElement;

    return { fixture, card };
  }

  it('should project title, subtitle, body, and footer slots with size and variant attributes', async () => {
    const { card } = await setup();

    expect(card.getAttribute('data-size')).toBe('lg');
    expect(card.getAttribute('data-variant')).toBe('outlined');
    expect(card.querySelector('[card-title]')?.textContent).toBe('Household');
    expect(card.querySelector('[card-subtitle]')?.textContent).toBe('Shared kitchen');
    expect(card.querySelector('.body-copy')?.textContent).toBe('Kowalski Kitchen');
    expect(card.querySelector('[card-footer]')?.textContent).toBe('Owner');
  });
});
