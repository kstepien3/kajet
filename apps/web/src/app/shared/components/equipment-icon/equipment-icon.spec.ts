import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';

import { type EquipmentType, EquipmentTypeSchema } from '@kajet/shared-contracts';

import { EquipmentIcon } from './equipment-icon';

describe('EquipmentIcon', () => {
  async function setup(inputs?: { type?: EquipmentType; showLabel?: boolean; size?: number }) {
    await TestBed.configureTestingModule({
      imports: [EquipmentIcon],
    }).compileComponents();

    const transloco = TestBed.inject(TranslocoService);
    const fixture = TestBed.createComponent(EquipmentIcon);
    fixture.componentRef.setInput('type', inputs?.type ?? 'pan');
    if (inputs?.showLabel !== undefined) fixture.componentRef.setInput('showLabel', inputs.showLabel);
    if (inputs?.size !== undefined) fixture.componentRef.setInput('size', inputs.size);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement, transloco };
  }

  it('should render custom SVG artwork and translated tooltip for all 9 EquipmentType keys', async () => {
    const { fixture, el } = await setup({ showLabel: false });
    const innerHtmlByType = new Set<string>();

    for (const eqType of EquipmentTypeSchema.options) {
      fixture.componentRef.setInput('type', eqType);
      await fixture.whenStable();

      const wrapper = el.querySelector<HTMLElement>('[data-testid="equipment-icon"]');
      const svg = el.querySelector<SVGElement>('svg');
      expect(wrapper).not.toBeNull();
      expect(svg).not.toBeNull();
      expect(svg?.getAttribute('aria-hidden')).toBe('true');
      expect(wrapper?.getAttribute('title')?.trim().length).toBeGreaterThan(0);
      expect(wrapper?.getAttribute('aria-label')?.trim().length).toBeGreaterThan(0);
      expect(el.querySelector('[data-testid="equipment-icon-label"]')).toBeNull();
      innerHtmlByType.add(svg?.innerHTML ?? '');
    }

    expect(innerHtmlByType.size).toBe(9);
  });

  it('should render visible translated label when showLabel is true and switch with language', async () => {
    const { fixture, el, transloco } = await setup({ type: 'baking_sheet', showLabel: true });

    const label = el.querySelector<HTMLElement>('[data-testid="equipment-icon-label"]');
    expect(label?.textContent?.trim()).toBe('Baking sheet');

    transloco.setActiveLang('pl');
    await fixture.whenStable();

    expect(label?.textContent?.trim()).toBe('Blacha do pieczenia');
  });
});
