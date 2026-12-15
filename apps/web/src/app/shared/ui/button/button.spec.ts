import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenButton } from './button';

describe('ZenButton', () => {
  @Component({
    template: `
      <button color="primary" size="md" variant="solid" zen-button>Save recipe</button>
      <a color="success" href="/recipes" variant="outline" zen-button>Browse</a>
      <button shape="circle" size="xl" surface="sunken" variant="surface" zen-button>+</button>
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
    const surfaceButton = buttons[1];
    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;

    return { fixture, button, surfaceButton, anchor };
  }

  it('should bind default type="button" and variant/color/size attributes on button hosts', async () => {
    const { button, surfaceButton, anchor } = await setup();

    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('data-color')).toBe('primary');
    expect(button.getAttribute('data-variant')).toBe('solid');
    expect(button.getAttribute('data-size')).toBe('md');
    expect(surfaceButton.getAttribute('data-shape')).toBe('circle');
    expect(surfaceButton.getAttribute('data-surface')).toBe('sunken');
    expect(surfaceButton.getAttribute('data-variant')).toBe('surface');
    expect(surfaceButton.getAttribute('data-size')).toBe('xl');
    expect(anchor.getAttribute('type')).toBeNull();
    expect(anchor.getAttribute('data-color')).toBe('success');
  });
});
