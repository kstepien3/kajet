import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenButton } from './button';

describe('ZenButton', () => {
  @Component({
    template: `
      <button color="primary" size="md" variant="solid" zen-button>Save recipe</button>
      <a color="success" href="/recipes" variant="outline" zen-button>Browse</a>
      <button shape="circle" size="lg" variant="outline" zen-button>+</button>
      <button color="primary" variant="soft" zen-button>Edit</button>
      <button color="primary" size="xl" variant="solid" zen-button>Start cooking</button>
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
    const softButton = buttons[2];
    const ctaButton = buttons[3];
    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;

    return { fixture, button, iconButton, softButton, ctaButton, anchor };
  }

  it('should bind default type="button" and variant/color/size attributes on button hosts', async () => {
    const { button, iconButton, anchor, ctaButton } = await setup();

    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('data-color')).toBe('primary');
    expect(button.getAttribute('data-variant')).toBe('solid');
    expect(button.getAttribute('data-size')).toBe('md');
    expect(iconButton.getAttribute('data-shape')).toBe('circle');
    expect(iconButton.getAttribute('data-variant')).toBe('outline');
    expect(iconButton.getAttribute('data-size')).toBe('lg');
    expect(ctaButton.getAttribute('data-size')).toBe('xl');
    expect(anchor.getAttribute('type')).toBeNull();
    expect(anchor.getAttribute('data-color')).toBe('success');
  });

  it('should bind the soft variant attribute on the host for tinted actions', async () => {
    const { softButton } = await setup();

    expect(softButton.getAttribute('data-variant')).toBe('soft');
    expect(softButton.getAttribute('data-color')).toBe('primary');
  });
});
