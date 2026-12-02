import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideTestTranslations } from '@/core';

import { KajetBrandLogo } from './brand-logo';

describe('KajetBrandLogo', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [KajetBrandLogo],
      providers: [provideRouter([]), provideTestTranslations()],
    }).compileComponents();

    const fixture = TestBed.createComponent(KajetBrandLogo);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('should render the custom Kajet notebook-leaf SVG mark', async () => {
    const { el } = await setup();

    const svg = el.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('data-testid')).toBe('kajet-notebook-leaf-logo');
  });
});
