import { TestBed } from '@angular/core/testing';

import { RecipePhoto } from './recipe-photo';

describe('RecipePhoto', () => {
  async function setup(inputs?: { imageUrl?: string | null; title?: string }) {
    await TestBed.configureTestingModule({
      imports: [RecipePhoto],
    }).compileComponents();

    const fixture = TestBed.createComponent(RecipePhoto);
    fixture.componentRef.setInput('title', inputs?.title ?? 'Szakszuka');
    if (inputs?.imageUrl !== undefined) fixture.componentRef.setInput('imageUrl', inputs.imageUrl);
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('should render lazy image when imageUrl is provided', async () => {
    const { el } = await setup({
      imageUrl: 'https://example.com/photo.jpg',
      title: 'Shakshuka',
    });

    const img = el.querySelector<HTMLImageElement>('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('https://example.com/photo.jpg');
    expect(img?.getAttribute('alt')).toBe('Shakshuka');
    expect(img?.getAttribute('loading')).toBe('lazy');
    expect(el.querySelector('[data-testid="recipe-photo-fallback"]')).toBeNull();
  });

  it('should render neutral placeholder fallback when imageUrl is missing', async () => {
    const { el } = await setup({
      imageUrl: null,
    });

    expect(el.querySelector('img')).toBeNull();
    const fallback = el.querySelector<HTMLElement>('[data-testid="recipe-photo-fallback"]');
    expect(fallback).not.toBeNull();
    expect(fallback?.querySelector('svg')).not.toBeNull();
  });

  it('should fall back gracefully to placeholder and reset when imageUrl changes', async () => {
    const { fixture, el } = await setup({
      imageUrl: 'https://example.com/broken.jpg',
    });

    const img = el.querySelector<HTMLImageElement>('img');
    expect(img).not.toBeNull();
    img?.dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(el.querySelector('img')).toBeNull();
    const fallback = el.querySelector<HTMLElement>('[data-testid="recipe-photo-fallback"]');
    expect(fallback).not.toBeNull();
    expect(fallback?.querySelector('svg')).not.toBeNull();

    fixture.componentRef.setInput('imageUrl', 'https://example.com/working.jpg');
    await fixture.whenStable();

    const nextImg = el.querySelector<HTMLImageElement>('img');
    expect(nextImg).not.toBeNull();
    expect(nextImg?.getAttribute('src')).toBe('https://example.com/working.jpg');
  });
});
