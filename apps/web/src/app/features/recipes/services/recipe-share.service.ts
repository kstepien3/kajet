import { DOCUMENT } from '@angular/common';
import type { HttpResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import type { RecipeResponse, RecipeSourcePlatform } from '@kajet/shared-contracts';
import { CameraIcon, FileTextIcon, GlobeIcon, LinkIcon, VideoIcon } from '@ui/icon/icons';

export interface SourcePlatformMeta {
  readonly icon: string;
  readonly labelKey: string;
}

export const SOURCE_PLATFORM_META: Record<RecipeSourcePlatform, SourcePlatformMeta> = {
  blog: { icon: GlobeIcon, labelKey: marker('RECIPES.PLATFORM_BLOG') },
  youtube: { icon: VideoIcon, labelKey: marker('RECIPES.PLATFORM_YOUTUBE') },
  pdf: { icon: FileTextIcon, labelKey: marker('RECIPES.PLATFORM_PDF') },
  instagram: { icon: CameraIcon, labelKey: marker('RECIPES.PLATFORM_INSTAGRAM') },
  other: { icon: LinkIcon, labelKey: marker('RECIPES.PLATFORM_OTHER') },
};

const CONTENT_DISPOSITION_FILENAME_RE = /filename="?([^";\n]+)"?/i;

function extractPdfFilename(response: HttpResponse<Blob>, recipe: RecipeResponse): string {
  const header = response.headers.get('Content-Disposition');
  const match = header ? CONTENT_DISPOSITION_FILENAME_RE.exec(header) : null;
  if (match?.[1]) return match[1].trim();

  const slug = recipe.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || `recipe-${recipe.id.slice(0, 8)}`}.pdf`;
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

@Service()
export class RecipeShareService {
  readonly #document = inject(DOCUMENT);

  async shareOrDownloadPdf(response: HttpResponse<Blob>, recipe: RecipeResponse): Promise<void> {
    const blob = response.body;
    if (!blob) throw new Error('Empty PDF response');

    const filename = extractPdfFilename(response, recipe);
    const file = new File([blob], filename, { type: 'application/pdf' });

    if (typeof navigator.canShare === 'function' && typeof navigator.share === 'function') {
      try {
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: recipe.title });
          return;
        }
      } catch (err) {
        if (isAbortError(err)) return;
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
        if (isAbortError(err)) return 'shared';
      }
    }

    const copied = await this.copyText(url);
    return copied ? 'copied' : 'failed';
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
