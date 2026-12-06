import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { createMockRecipe } from '../testing/mock-recipe';
import { RecipeShareService } from './recipe-share.service';

describe('RecipeShareService', () => {
  const recipe = createMockRecipe();

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    return { service: TestBed.inject(RecipeShareService) };
  }

  it('should silently ignore AbortError from navigator.share without falling back to download', async () => {
    const { service } = setup();
    const abortError = new Error('Share canceled');
    abortError.name = 'AbortError';

    const canShareMock = vi.fn().mockReturnValue(true);
    const shareMock = vi.fn().mockRejectedValue(abortError);
    Object.defineProperty(navigator, 'canShare', { value: canShareMock, configurable: true });
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:ignored');

    const response = new HttpResponse<Blob>({
      body: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="test.pdf"' }),
    });

    await service.shareOrDownloadPdf(response, recipe);

    expect(shareMock).toHaveBeenCalledTimes(1);
    expect(createObjectUrlSpy).not.toHaveBeenCalled();
  });

  it('should copy source URL to clipboard and fall back to copy when navigator.share is unavailable', async () => {
    const { service } = setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });

    const copied = await service.copyText('https://example.com/recipe');
    expect(copied).toBe(true);
    expect(writeTextMock).toHaveBeenCalledWith('https://example.com/recipe');

    const shareResult = await service.shareSourceUrl('Shakshuka', 'https://example.com/recipe');
    expect(shareResult).toBe('copied');
  });
});
