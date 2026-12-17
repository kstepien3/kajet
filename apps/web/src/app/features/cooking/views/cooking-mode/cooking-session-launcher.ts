import { inject, Service, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { ZenDialogService } from '@ui/dialog';

import { resolveSessionLaunchAction } from '../../cooking-launch';
import { AudioCueService } from '../../services/audio-cue.service';
import { CookingSessionStorageService } from '../../services/cooking-session-storage.service';
import { CookingSessionStore } from '../../store/cooking-session.store';
import { openSessionConfirmDialog, REPLACE_DIALOG_KEYS, RESTART_DIALOG_KEYS } from './cooking-mode-dialogs';

/**
 * Session-launch orchestration for Cooking Mode: resolves the stored session against the route,
 * runs the replace/restart confirmation, and owns where exits land. Split out of the view so the
 * component stays focused on rendering.
 */
@Service()
export class CookingSessionLauncher {
  readonly #router = inject(Router);
  readonly #store = inject(CookingSessionStore);
  readonly #dialog = inject(ZenDialogService);
  readonly #transloco = inject(TranslocoService);
  readonly #audioCue = inject(AudioCueService);
  readonly #sessionStorage = inject(CookingSessionStorageService);

  readonly #returnTo = signal('/recipes');

  /** Resolves the stored session against the route and starts, resumes, or confirms a launch. */
  launch(recipeId: string, returnTo: string, launchPortions: number | null): void {
    this.#returnTo.set(returnTo);
    const stored = this.#sessionStorage.read();
    const action = resolveSessionLaunchAction(stored, recipeId, launchPortions);

    switch (action) {
      case 'resume':
        this.#store.startSession({ recipeId, cookPortions: launchPortions, mode: 'resume' });
        return;
      case 'fresh':
        this.#store.startSession({ recipeId, cookPortions: launchPortions, mode: 'fresh' });
        return;
      case 'confirm-replace':
        void this.#confirmLaunch(recipeId, launchPortions, 'replace');
        return;
      case 'confirm-restart':
        void this.#confirmLaunch(recipeId, launchPortions, 'restart');
        return;
    }
  }

  /** Clears the session and leaves for the resolved exit target. */
  leave(): void {
    // Resolve before clearSession(): the 404 check reads the error state it resets.
    const target = this.exitTarget();
    this.#store.clearSession();
    void this.#router.navigateByUrl(target);
  }

  /** Leaves an error screen without clearing `localStorage` (404 cleanup already ran on fetch error). */
  leaveError(): void {
    const target = this.exitTarget();
    this.#store.clearError();
    void this.#router.navigateByUrl(target);
  }

  /** Where exits land: the validated launch source, or the cookbook when the recipe 404s. */
  exitTarget(): string {
    // On 404 the default returnTo (/recipes/:id) is the missing recipe's own Kartka,
    // so Back falls back to the cookbook instead of landing on another 404.
    return this.#store.isRecipeMissing() ? '/recipes' : this.#returnTo();
  }

  async #confirmLaunch(recipeId: string, launchPortions: number | null, kind: 'replace' | 'restart'): Promise<void> {
    const confirmed = await openSessionConfirmDialog(
      this.#dialog,
      this.#transloco,
      kind === 'replace' ? REPLACE_DIALOG_KEYS : RESTART_DIALOG_KEYS
    );
    if (confirmed) {
      this.#audioCue.unlock();
      this.#store.startSession({ recipeId, cookPortions: launchPortions, mode: 'fresh' });
      return;
    }
    // Cancelled: keep the stored session untouched — a restart launch resumes it with its own
    // portions (`null` keeps the stored ones), a replace launch steps aside.
    if (kind === 'restart') {
      this.#store.startSession({ recipeId, cookPortions: null, mode: 'resume' });
    } else {
      void this.#router.navigateByUrl(this.#returnTo());
    }
  }
}
