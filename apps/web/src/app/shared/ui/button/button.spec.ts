import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenButton } from './button';

describe('ZenButton', () => {
  @Component({
    template: `
      <button color="primary" size="md" variant="solid" zen-button>Save recipe</button>
      <a color="success" href="/recipes" variant="outline" zen-button>Browse</a>
      <button shape="circle" size="lg" variant="outline" zen-button>+</button>
    `,
    imports: [ZenButton],
  })
  class HostComponent {}

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const buttons = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    const button = buttons[0];
    const iconButton = buttons[1];
    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;

    return { fixture, button, iconButton, anchor };
  }

  it('should bind default type="button" and variant/color/size attributes on button hosts', async () => {
    const { button, iconButton, anchor } = await setup();

    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('data-color')).toBe('primary');
    expect(button.getAttribute('data-variant')).toBe('solid');
    expect(button.getAttribute('data-size')).toBe('md');
    expect(iconButton.getAttribute('data-shape')).toBe('circle');
    expect(iconButton.getAttribute('data-variant')).toBe('outline');
    expect(iconButton.getAttribute('data-size')).toBe('lg');
    expect(anchor.getAttribute('type')).toBeNull();
    expect(anchor.getAttribute('data-color')).toBe('success');
  });
});
