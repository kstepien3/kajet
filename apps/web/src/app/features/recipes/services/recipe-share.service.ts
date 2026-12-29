import { DOCUMENT } from '@angular/common';
import type { HttpResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';

import type { RecipeResponse } from '@kajet/shared-contracts';

@Service()
export class RecipeShareService {
  readonly #document = inject(DOCUMENT);
  readonly #contentDispositionFilenameRe = /filename="?([^";\n]+)"?/i;

  async shareOrDownloadPdf(response: HttpResponse<Blob>, recipe: RecipeResponse): Promise<void> {
    const blob = response.body;
    if (!blob) throw new Error('Empty PDF response');

    const filename = this.#extractPdfFilename(response, recipe);
    const file = new File([blob], filename, { type: 'application/pdf' });

    if (typeof navigator.canShare === 'function' && typeof navigator.share === 'function') {
      try {
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: recipe.title });
          return;
        }
      } catch (err) {
        if (this.#isAbortError(err)) return;
      }
    }

    this.#triggerDownload(blob, filename);
  }

  async copyText(value: string): Promise<boolean> {
    if (!navigator.clipboard?.writeText) return false;
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return false;
    }
  }

  async shareSourceUrl(title: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return 'shared';
      } catch (err) {
        if (this.#isAbortError(err)) return 'shared';
      }
    }

    const copied = await this.copyText(url);
    return copied ? 'copied' : 'failed';
  }

  #extractPdfFilename(response: HttpResponse<Blob>, recipe: RecipeResponse): string {
    const header = response.headers.get('Content-Disposition');
    const match = header ? this.#contentDispositionFilenameRe.exec(header) : null;
    if (match?.[1]) return match[1].trim();

    const slug = recipe.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    return `${slug || `recipe-${recipe.id.slice(0, 8)}`}.pdf`;
  }

  #isAbortError(err: unknown): boolean {
    return err instanceof Error && err.name === 'AbortError';
  }

  #triggerDownload(blob: Blob, filename: string): void {
    const objectUrl = URL.createObjectURL(blob);
    const anchor = this.#document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.style.display = 'none';
    this.#document.body.appendChild(anchor);
    try {
      anchor.click();
    } finally {
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    }
  }
}
