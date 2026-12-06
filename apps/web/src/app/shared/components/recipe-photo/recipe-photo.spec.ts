import { TestBed } from '@angular/core/testing';

import { RecipePhoto } from './recipe-photo';

describe('RecipePhoto', () => {
  async function setup(inputs?: {
    imageUrl?: string | null;
    title?: string;
    emoji?: string | null;
    bgTint?: string | null;
  }) {
    await TestBed.configureTestingModule({
      imports: [RecipePhoto],
    }).compileComponents();

    const fixture = TestBed.createComponent(RecipePhoto);
    fixture.componentRef.setInput('title', inputs?.title ?? 'Szakszuka');
    if (inputs?.imageUrl !== undefined) fixture.componentRef.setInput('imageUrl', inputs.imageUrl);
    if (inputs?.emoji !== undefined) fixture.componentRef.setInput('emoji', inputs.emoji);
    if (inputs?.bgTint !== undefined) fixture.componentRef.setInput('bgTint', inputs.bgTint);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('should render lazy image when imageUrl is provided', async () => {
    const { el } = await setup({
      imageUrl: 'https://example.com/photo.jpg',
      title: 'Shakshuka',
      emoji: '🍳',
    });

    const img = el.querySelector<HTMLImageElement>('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('https://example.com/photo.jpg');
    expect(img?.getAttribute('alt')).toBe('Shakshuka');
    expect(img?.getAttribute('loading')).toBe('lazy');
    expect(el.querySelector('[data-testid="recipe-photo-fallback"]')).toBeNull();
  });

  it('should render emoji and bgTint fallback when imageUrl is missing', async () => {
    const { el } = await setup({
      imageUrl: null,
      emoji: '🥣',
      bgTint: '#F4F0E8',
    });

    expect(el.querySelector('img')).toBeNull();
    const fallback = el.querySelector<HTMLElement>('[data-testid="recipe-photo-fallback"]');
    expect(fallback).not.toBeNull();
    expect(fallback?.textContent?.trim()).toBe('🥣');
    expect(fallback?.style.backgroundColor).toBe('rgb(244, 240, 232)');
  });

  it('should fall back gracefully to emoji and reset when imageUrl changes', async () => {
    const { fixture, el } = await setup({
      imageUrl: 'https://example.com/broken.jpg',
      emoji: '🥧',
      bgTint: '#FEF3C7',
    });

    const img = el.querySelector<HTMLImageElement>('img');
    expect(img).not.toBeNull();
    img?.dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(el.querySelector('img')).toBeNull();
    const fallback = el.querySelector<HTMLElement>('[data-testid="recipe-photo-fallback"]');
    expect(fallback?.textContent?.trim()).toBe('🥧');

    fixture.componentRef.setInput('imageUrl', 'https://example.com/working.jpg');
    await fixture.whenStable();

    const nextImg = el.querySelector<HTMLImageElement>('img');
    expect(nextImg).not.toBeNull();
    expect(nextImg?.getAttribute('src')).toBe('https://example.com/working.jpg');
  });
});
