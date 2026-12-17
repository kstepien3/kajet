import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { ZenDialogService } from '@ui/dialog';

import {
  type CookingSessionConfirmData,
  CookingSessionConfirmDialog,
} from '../../components/cooking-session-confirm-dialog/cooking-session-confirm-dialog';
import type { StepDependencyPrompt } from '../../cooking-session.types';
import type { SessionConfirmKeys } from './cooking-mode.types';
import { formatDependencyCopy } from './cooking-mode.view-model';

// Dialog copy is referenced through variables; `marker()` wraps each key for transloco extraction.
export const DISCARD_DIALOG_KEYS: SessionConfirmKeys = {
  title: marker('COOKING.DISCARD_TITLE'),
  body: marker('COOKING.DISCARD_BODY'),
  action: marker('COOKING.DISCARD_ACTION'),
};

export const REPLACE_DIALOG_KEYS: SessionConfirmKeys = {
  title: marker('COOKING.REPLACE_TITLE'),
  body: marker('COOKING.REPLACE_BODY'),
  action: marker('COOKING.REPLACE_ACTION'),
};

export const RESTART_DIALOG_KEYS: SessionConfirmKeys = {
  title: marker('COOKING.RESTART_TITLE'),
  body: marker('COOKING.RESTART_BODY'),
  action: marker('COOKING.RESTART_ACTION'),
};

export const DEPENDENCY_DIALOG_KEYS: SessionConfirmKeys = {
  title: marker('COOKING.DEPENDENCY_CONFIRM_TITLE'),
  body: marker('COOKING.DEPENDENCY_CONFIRM_BODY'),
  action: marker('COOKING.DEPENDENCY_CONTINUE'),
};

// The soft dialog's cancel label and the label-less body variant; `marker()` keeps the keys
// extractable outside a component. The plain body drops the "({{label}})" parenthetical when
// the dependency label is empty or repeats its default step name.
const DEPENDENCY_WAIT_LABEL = marker('COOKING.DEPENDENCY_WAIT');
const DEPENDENCY_BODY_PLAIN = marker('COOKING.DEPENDENCY_CONFIRM_BODY_PLAIN');

interface SessionConfirmOverrides {
  body?: string;
  cancelLabel?: string;
  confirmColor?: CookingSessionConfirmData['confirmColor'];
}

/** Confirms discarding an active cooking session; resolves to whether the cook confirmed. */
export function confirmDiscardCookingSession(
  dialog: ZenDialogService,
  transloco: TranslocoService
): Promise<boolean | undefined> {
  return openSessionConfirmDialog(dialog, transloco, DISCARD_DIALOG_KEYS);
}

/** Opens the shared session confirm dialog with the given copy; resolves to whether the cook confirmed. */
export function openSessionConfirmDialog(
  dialog: ZenDialogService,
  transloco: TranslocoService,
  keys: SessionConfirmKeys,
  overrides: SessionConfirmOverrides = {}
): Promise<boolean | undefined> {
  const ref = dialog.open<CookingSessionConfirmDialog, CookingSessionConfirmData, boolean>(
    CookingSessionConfirmDialog,
    {
      header: transloco.translate(keys.title),
      closeLabel: transloco.translate('COMMON.CLOSE'),
      size: 'sm',
      data: {
        body: overrides.body ?? transloco.translate(keys.body),
        confirmLabel: transloco.translate(keys.action),
        cancelLabel: overrides.cancelLabel,
        confirmColor: overrides.confirmColor,
      },
    }
  );
  return ref.closed;
}

/**
 * The soft forward-entry confirmation for a running Step Dependency: names the running step and
 * remaining time. "Continue anyway" (the primary, non-danger confirm) means advance; anything else stays.
 * The body drops the dependency label parenthetical when the distinct label is empty.
 */
export async function confirmDependencyAdvance(
  dialog: ZenDialogService,
  transloco: TranslocoService,
  prompt: StepDependencyPrompt,
  dependencyLabel: string
): Promise<boolean | undefined> {
  return openSessionConfirmDialog(dialog, transloco, DEPENDENCY_DIALOG_KEYS, {
    body: formatDependencyCopy({
      number: prompt.dependencyStepNumber,
      label: dependencyLabel,
      remainingSeconds: prompt.remainingSeconds,
      target: prompt.targetStepNumber,
      keys: { labeled: DEPENDENCY_DIALOG_KEYS.body, plain: DEPENDENCY_BODY_PLAIN },
      translate: (key, params) => transloco.translate(key, params),
    }),
    cancelLabel: transloco.translate(DEPENDENCY_WAIT_LABEL),
    confirmColor: 'primary',
  });
}
