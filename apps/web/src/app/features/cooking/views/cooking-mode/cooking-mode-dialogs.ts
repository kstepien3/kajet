import { TranslocoService } from '@jsverse/transloco';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { ZenDialogService } from '@ui/dialog';

import {
  type CookingSessionConfirmData,
  CookingSessionConfirmDialog,
} from '../../components/cooking-session-confirm-dialog/cooking-session-confirm-dialog';
import type { StepDependencyGate } from '../../cooking-session.types';
import { formatTimerCountdown } from '../../cooking-timer';
import type { SessionConfirmKeys } from './cooking-mode.types';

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

// The soft dialog's cancel label; `marker()` keeps the key extractable outside a component.
const DEPENDENCY_WAIT_LABEL = marker('COOKING.DEPENDENCY_WAIT');

interface SessionConfirmOverrides {
  body?: string;
  cancelLabel?: string;
  confirmColor?: CookingSessionConfirmData['confirmColor'];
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
 * The soft forward-entry confirmation for a dependency gate: names the running prereq and the
 * remaining time. "Continue anyway" (the primary, non-danger confirm) means advance; anything else stays.
 */
export async function confirmDependencyAdvance(
  dialog: ZenDialogService,
  transloco: TranslocoService,
  gate: StepDependencyGate,
  prereqLabel: string
): Promise<boolean | undefined> {
  return openSessionConfirmDialog(dialog, transloco, DEPENDENCY_DIALOG_KEYS, {
    body: transloco.translate(DEPENDENCY_DIALOG_KEYS.body, {
      number: gate.prereqNumber,
      label: prereqLabel,
      remaining: formatTimerCountdown(gate.remainingSeconds),
      target: gate.targetStepNumber,
    }),
    cancelLabel: transloco.translate(DEPENDENCY_WAIT_LABEL),
    confirmColor: 'primary',
  });
}
