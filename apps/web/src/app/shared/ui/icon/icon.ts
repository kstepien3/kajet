import { booleanAttribute, ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

export type IconSvgObject = readonly (readonly [string, Record<string, string | number>])[];
export type ZenIconInput = IconSvgObject | string;

@Component({
  selector: 'zen-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
      [attr.fill]="fill()"
      [attr.height]="size()"
      [attr.stroke]="stroke()"
      [attr.stroke-linecap]="strokeLinecap()"
      [attr.stroke-linejoin]="strokeLinejoin()"
      [attr.stroke-width]="strokeWidthAttr()"
      [attr.viewBox]="viewBox()"
      [attr.width]="size()"
      [innerHTML]="safeSvgContent()"
      [style.color]="color()"
    ></svg>
  `,
  styles: [':host { display: inline-flex; line-height: 0; }'],
})
export class ZenIcon {
  readonly icon = input.required<ZenIconInput>();
  readonly size = input<number>(24);
  readonly absoluteStrokeWidth = input<boolean, unknown>(false, { transform: booleanAttribute });
  readonly strokeWidth = input<number>(2);
  readonly color = input<string>('currentColor');

  readonly #sanitizer = inject(DomSanitizer);
  protected readonly DEFAULT_BASE_SIZE = 24;

  protected readonly isSvgString = computed(() => typeof this.icon() === 'string');

  protected readonly viewBox = computed(() => {
    const iconData = this.icon();
    if (typeof iconData === 'string') {
      const match = /viewBox="([^"]+)"/.exec(iconData);
      return match ? match[1] : `0 0 ${this.DEFAULT_BASE_SIZE} ${this.DEFAULT_BASE_SIZE}`;
    }
    return `0 0 ${this.DEFAULT_BASE_SIZE} ${this.DEFAULT_BASE_SIZE}`;
  });

  protected readonly baseSize = computed(() => {
    const parts = this.viewBox().split(/\s+/);
    return parts.length === 4 ? Number.parseFloat(parts[2]) || this.DEFAULT_BASE_SIZE : this.DEFAULT_BASE_SIZE;
  });

  protected readonly calculatedStrokeWidth = computed(() => {
    if (!this.absoluteStrokeWidth()) {
      return this.strokeWidth();
    }
    return (this.strokeWidth() * this.baseSize()) / this.size();
  });

  protected readonly fill = computed(() => {
    const iconData = this.icon();
    if (typeof iconData === 'string') {
      const rootTag = /<svg\b[^>]*>/.exec(iconData)?.[0] ?? '';
      const fillMatch = /\bfill="([^"]+)"/.exec(rootTag);
      if (fillMatch) {
        return fillMatch[1];
      }
      return rootTag.includes('stroke=') ? 'none' : 'currentColor';
    }
    return 'none';
  });

  protected readonly stroke = computed(() => {
    const iconData = this.icon();
    if (typeof iconData === 'string') {
      const rootTag = /<svg\b[^>]*>/.exec(iconData)?.[0] ?? '';
      const strokeMatch = /\bstroke="([^"]+)"/.exec(rootTag);
      return strokeMatch ? strokeMatch[1] : 'none';
    }
    return 'currentColor';
  });

  protected readonly strokeWidthAttr = computed(() => {
    if (!this.isSvgString() || this.stroke() !== 'none') {
      return this.calculatedStrokeWidth();
    }
    return null;
  });

  protected readonly strokeLinecap = computed(() => (!this.isSvgString() || this.stroke() !== 'none' ? 'round' : null));

  protected readonly strokeLinejoin = computed(() =>
    !this.isSvgString() || this.stroke() !== 'none' ? 'round' : null
  );

  protected readonly safeSvgContent = computed<SafeHtml>(() => {
    const iconData = this.icon();

    if (typeof iconData === 'string') {
      const innerMarkup = iconData.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
      return this.#sanitizer.bypassSecurityTrustHtml(innerMarkup);
    }

    const htmlString = iconData.map(([tag, attrs]) => this.#buildTag(tag, attrs)).join('');
    return this.#sanitizer.bypassSecurityTrustHtml(htmlString);
  });

  #buildTag(tag: string, attrs: Record<string, string | number>): string {
    const attributes = Object.entries(attrs)
      .filter(([key]) => !['strokeWidth', 'stroke-width'].includes(key))
      .map(([key, value]) => `${this.#toKebabCase(key)}="${value}"`)
      .join(' ');

    return `<${tag} ${attributes} stroke-width="${this.calculatedStrokeWidth()}"></${tag}>`;
  }

  #toKebabCase(value: string): string {
    return value.replaceAll(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  }
}
