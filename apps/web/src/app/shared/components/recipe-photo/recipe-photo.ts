import { NgOptimizedImage } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { ZenIcon } from '@ui/icon';
import { UtensilsCrossedIcon } from '@ui/icon/icons';

@Component({
  selector: 'app-recipe-photo',
  imports: [NgOptimizedImage, ZenIcon],
  templateUrl: './recipe-photo.html',
  styleUrl: './recipe-photo.scss',
})
export class RecipePhoto {
  readonly imageUrl = input<string | null>(null);
  readonly title = input.required<string>();
  readonly fallbackIconSize = input<number>(28);

  protected readonly fallbackIcon = UtensilsCrossedIcon;

  protected readonly hasFailed = computed(() => {
    const url = this.imageUrl();
    return Boolean(url) && this.#failedUrl() === url;
  });

  protected readonly showImage = computed(() => Boolean(this.imageUrl()?.trim()) && !this.hasFailed());

  readonly #failedUrl = signal<string | null>(null);

  protected onImageError(): void {
    this.#failedUrl.set(this.imageUrl());
  }
}
