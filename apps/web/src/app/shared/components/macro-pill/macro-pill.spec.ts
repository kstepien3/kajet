import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';

import type { MacroProfile } from '@kajet/shared-contracts';

import { MacroPill } from './macro-pill';

describe('MacroPill', () => {
  const sampleMacros: MacroProfile = {
    kcal: 390,
    proteinG: 22,
    carbsG: 26,
    fatG: 21,
  };

  async function setup(inputs?: {
    macros?: MacroProfile | null;
    isMacroMode?: boolean;
    portions?: number;
    compact?: boolean;
  }) {
    await TestBed.configureTestingModule({
      imports: [MacroPill],
    }).compileComponents();

    const transloco = TestBed.inject(TranslocoService);
    const fixture = TestBed.createComponent(MacroPill);
    fixture.componentRef.setInput('macros', inputs?.macros ?? null);
    fixture.componentRef.setInput('isMacroMode', inputs?.isMacroMode ?? false);
    if (inputs?.portions !== undefined) fixture.componentRef.setInput('portions', inputs.portions);
    if (inputs?.compact !== undefined) fixture.componentRef.setInput('compact', inputs.compact);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, transloco };
  }

  it('should render nothing in Simple Mode even when macros are present', async () => {
    const { el } = await setup({ macros: sampleMacros, isMacroMode: false });

    expect(el.textContent?.trim()).toBe('');
    expect(el.querySelector('[data-testid="macro-pill"]')).toBeNull();
  });

  it('should render scaled macros in Macro Mode and update labels when language changes', async () => {
    const { fixture, el, transloco } = await setup({
      macros: sampleMacros,
      isMacroMode: true,
      portions: 1.5,
    });

    const pill = el.querySelector<HTMLElement>('[data-testid="macro-pill"]');
    expect(pill).not.toBeNull();
    expect(pill?.textContent).toContain('585 kcal');
    expect(pill?.textContent).toContain('P 33g');
    expect(pill?.textContent).toContain('C 39g');
    expect(pill?.textContent).toContain('F 31.5g');

    transloco.setActiveLang('pl');
    await fixture.whenStable();

    expect(pill?.textContent).toContain('585 kcal');
    expect(pill?.textContent).toContain('B 33g');
    expect(pill?.textContent).toContain('W 39g');
    expect(pill?.textContent).toContain('T 31,5g');
  });

  it('should handle null macros gracefully in Macro Mode', async () => {
    const { fixture, el } = await setup({ macros: null, isMacroMode: true });

    const pill = el.querySelector<HTMLElement>('[data-testid="macro-pill"]');
    expect(pill).not.toBeNull();
    expect(pill?.textContent?.trim()).toBe('Macros not provided');

    fixture.componentRef.setInput('compact', true);
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="macro-pill"]')).toBeNull();
  });

  it('should treat non-finite macro fields as unavailable in Macro Mode', async () => {
    const { el } = await setup({
      macros: { kcal: Number.NaN, proteinG: 10, carbsG: 20, fatG: 5 },
      isMacroMode: true,
    });

    expect(el.querySelector('[data-testid="macro-pill"]')?.textContent?.trim()).toBe('Macros not provided');
  });

  it('should render compact kcal-only label when compact is true', async () => {
    const { el } = await setup({
      macros: sampleMacros,
      isMacroMode: true,
      compact: true,
    });

    const pill = el.querySelector<HTMLElement>('[data-testid="macro-pill"]');
    expect(pill?.textContent?.trim()).toBe('390 kcal');
  });
});
