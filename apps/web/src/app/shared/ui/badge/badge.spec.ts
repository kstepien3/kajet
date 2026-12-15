import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenBadge } from './badge';

describe('ZenBadge', () => {
  @Component({
    template: '<zen-badge borderless color="success" size="md" variant="subtle">Owner</zen-badge>',
    imports: [ZenBadge],
  })
  class HostComponent {}

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const badge = fixture.nativeElement.querySelector('zen-badge') as HTMLElement;

    return { fixture, badge };
  }

  it('should bind color, size, and variant attributes and render badge text', async () => {
    const { badge } = await setup();

    expect(badge.getAttribute('data-color')).toBe('success');
    expect(badge.getAttribute('data-size')).toBe('md');
    expect(badge.getAttribute('data-variant')).toBe('subtle');
    expect(badge.hasAttribute('data-borderless')).toBe(true);
    expect(badge.textContent?.trim()).toBe('Owner');
  });
});
