import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenButton } from './button';

describe('ZenButton', () => {
  @Component({
    template: `
      <button color="primary" size="md" variant="solid" zen-button>Save recipe</button>
      <a color="success" href="/recipes" variant="outline" zen-button>Browse</a>
    `,
    imports: [ZenButton],
    changeDetection: ChangeDetectionStrategy.OnPush,
  })
  class HostComponent {}

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;

    return { fixture, button, anchor };
  }

  it('should bind default type="button" and variant/color/size attributes on button hosts', async () => {
    const { button, anchor } = await setup();

    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('data-color')).toBe('primary');
    expect(button.getAttribute('data-variant')).toBe('solid');
    expect(button.getAttribute('data-size')).toBe('md');
    expect(anchor.getAttribute('type')).toBeNull();
    expect(anchor.getAttribute('data-color')).toBe('success');
  });
});
