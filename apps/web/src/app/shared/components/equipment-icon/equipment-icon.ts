import { booleanAttribute, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { EquipmentType } from '@kajet/shared-contracts';
import { ZenIcon } from '@ui/icon';

interface EquipmentMeta {
  readonly labelKey: string;
  readonly svg: string;
  /**
   * Kartka icon-tile tone, mirrored 1:1 from the prototype's EQUIPMENT_CATALOG
   * (docs/reference/prototype-recipes.tsx): heat-producing equipment renders
   * terracotta, prep equipment sage. Exposed as `[attr.data-tone]` so views and
   * SCSS stay tone-agnostic.
   */
  readonly tone: 'terracotta' | 'sage';
}

@Component({
  selector: 'app-equipment-icon',
  imports: [ZenIcon],
  templateUrl: './equipment-icon.html',
  styleUrl: './equipment-icon.scss',
})
export class EquipmentIcon {
  readonly type = input.required<EquipmentType>();
  readonly size = input<number>(18);
  readonly showLabel = input(false, { transform: booleanAttribute });
  readonly layout = input<'row' | 'tile'>('row');
  readonly selected = input(false, { transform: booleanAttribute });

  protected readonly meta = computed(() => this.#equipmentCatalog[this.type()]);
  protected readonly tone = computed(() => this.meta().tone);

  protected readonly label = computed(() => {
    void this.#activeLang();
    return this.#transloco.translate(this.meta().labelKey);
  });

  readonly #transloco = inject(TranslocoService);
  readonly #activeLang = toSignal(this.#transloco.langChanges$, { initialValue: this.#transloco.getActiveLang() });
  readonly #equipmentCatalog: Record<EquipmentType, EquipmentMeta> = {
    pan: {
      labelKey: marker('EQUIPMENT.PAN'),
      tone: 'terracotta',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="12" r="6.5"/><circle cx="10" cy="12" r="3.5" stroke-opacity="0.45"/><path d="M15.5 15.5L21 20" stroke-width="2.2"/></svg>',
    },
    pot: {
      labelKey: marker('EQUIPMENT.POT'),
      tone: 'terracotta',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-7Z"/><path d="M3 12h2M19 12h2"/><path d="M7 7h10"/><path d="M10 7V5.5a1.5 1.5 0 0 1 1.5-1.5h1a1.5 1.5 0 0 1 1.5 1.5V7"/></svg>',
    },
    oven: {
      labelKey: marker('EQUIPMENT.OVEN'),
      tone: 'terracotta',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18"/><circle cx="7" cy="6.5" r="0.7" fill="currentColor"/><circle cx="10.5" cy="6.5" r="0.7" fill="currentColor"/><circle cx="17" cy="6.5" r="0.7" fill="currentColor"/><rect x="6.5" y="12" width="11" height="5.5" rx="1"/></svg>',
    },
    blender: {
      labelKey: marker('EQUIPMENT.BLENDER'),
      tone: 'sage',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10l-1.5 10h-7L7 4Z"/><path d="M17 6h2a1.5 1.5 0 0 1 0 3h-2.3"/><path d="M7.5 14h9l1 5.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1l1-5.5Z"/><circle cx="12" cy="17.2" r="1" fill="currentColor"/></svg>',
    },
    baking_sheet: {
      labelKey: marker('EQUIPMENT.BAKING_SHEET'),
      tone: 'terracotta',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="2"/><rect x="5.5" y="8.5" width="13" height="7" rx="1" stroke-opacity="0.55"/><path d="M2 10v4M22 10v4"/></svg>',
    },
    air_fryer: {
      labelKey: marker('EQUIPMENT.AIR_FRYER'),
      tone: 'sage',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h12a2 2 0 0 1 2 2v11a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2Z"/><path d="M4 12h16"/><path d="M9.5 15.5h5" stroke-width="2.2"/><circle cx="9" cy="8" r="0.8" fill="currentColor"/><circle cx="12" cy="8" r="0.8" fill="currentColor"/><circle cx="15" cy="8" r="0.8" fill="currentColor"/></svg>',
    },
    food_processor: {
      labelKey: marker('EQUIPMENT.FOOD_PROCESSOR'),
      tone: 'sage',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 18h14a1.5 1.5 0 0 1 1.5 1.5v.5h-17v-.5A1.5 1.5 0 0 1 5 18Z"/><path d="M7 7h10l-1.2 8.5a2 2 0 0 1-2 1.7h-3.6a2 2 0 0 1-2-1.7L7 7Z"/><path d="M9 4h6l1 3H8l1-3Z"/><path d="M17 9h2a1.5 1.5 0 0 1 0 3h-2.3"/></svg>',
    },
    knife_board: {
      labelKey: marker('EQUIPMENT.KNIFE_BOARD'),
      tone: 'sage',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="12" height="15" rx="2"/><circle cx="9" cy="8" r="0.8" fill="currentColor"/><path d="M18.5 4v9.5a2 2 0 0 0 2 2V4h-2Z"/><path d="M19.5 15.5V20"/></svg>',
    },
    bowl: {
      labelKey: marker('EQUIPMENT.BOWL'),
      tone: 'sage',
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11h18a9 9 0 0 1-18 0Z"/><path d="M8 19.5h8"/></svg>',
    },
  };
}
