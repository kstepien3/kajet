import { NgOptimizedImage } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';

const TAILWIND_BG_BRACKET_RE = /^bg-\[(.+)\]$/;

function resolveBgTint(raw: string | null): string {
  const trimmed = raw?.trim();
  if (!trimmed) return 'var(--muted)';
  const bracketMatch = TAILWIND_BG_BRACKET_RE.exec(trimmed);
  if (bracketMatch?.[1]) return bracketMatch[1];
  return trimmed;
}

@Component({
  selector: 'app-recipe-photo',
  imports: [NgOptimizedImage],
  templateUrl: './recipe-photo.html',
  styleUrl: './recipe-photo.scss',
})
export class RecipePhoto {
  readonly imageUrl = input<string | null>(null);
  readonly title = input.required<string>();
  readonly emoji = input<string | null>(null);
  readonly bgTint = input<string | null>(null);

  protected readonly hasFailed = computed(() => {
    const url = this.imageUrl();
    return Boolean(url) && this.#failedUrl() === url;
  });

  protected readonly showImage = computed(() => Boolean(this.imageUrl()?.trim()) && !this.hasFailed());
  protected readonly fallbackEmoji = computed(() => {
    const trimmed = this.emoji()?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : '🍽️';
  });
  protected readonly resolvedBgTint = computed(() => resolveBgTint(this.bgTint()));

  readonly #failedUrl = signal<string | null>(null);

  protected onImageError(): void {
    this.#failedUrl.set(this.imageUrl());
  }
}
