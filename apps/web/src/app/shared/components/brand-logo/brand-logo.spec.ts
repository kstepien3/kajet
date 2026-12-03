import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { KajetBrandLogo } from './brand-logo';

describe('KajetBrandLogo', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [KajetBrandLogo],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(KajetBrandLogo);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('should render the 44x44 open-book squircle logo when size is set', async () => {
    const { fixture, el } = await setup();
    fixture.componentRef.setInput('size', 44);
    await fixture.whenStable();

    const svg = el.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('data-testid')).toBe('kajet-notebook-leaf-logo');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 44 44');
    expect(svg?.getAttribute('width')).toBe('44');
    expect(svg?.getAttribute('height')).toBe('44');
    expect(svg?.querySelector('.logo-leaf-vein')).toBeNull();
    const lines = svg?.querySelectorAll('.logo-lines');
    expect(lines?.length).toBe(2);
    expect(lines?.[1]?.getAttribute('d')).toContain('M25.5 17H31.5');
  });

  it('should render a link by default and a non-link mark when link is null', async () => {
    const { fixture, el } = await setup();
    expect(el.querySelector('a.brand-logo-link')).not.toBeNull();

    fixture.componentRef.setInput('link', null);
    await fixture.whenStable();

    expect(el.querySelector('a.brand-logo-link')).toBeNull();
    expect(el.querySelector('span.brand-logo-mark')).not.toBeNull();
  });
});
