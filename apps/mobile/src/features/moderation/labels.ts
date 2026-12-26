import type { PhotoDecision, SpotDecision } from '@bike-parking/contracts';
import { i18n } from '@bike-parking/i18n';

const reasonKeys = {
  new_submission: 'newSubmission',
  additional_photo: 'additionalPhoto',
  possible_duplicate: 'possibleDuplicate',
  import: 'import',
  mocked_position: 'mockedPosition',
} as const;

export function reviewReason(reason: string) {
  const key = reason in reasonKeys ? reasonKeys[reason as keyof typeof reasonKeys] : 'manual';
  return i18n.t(`moderation.reasons.${key}`);
}

export type Decision = { kind: 'spot'; action: SpotDecision['action']; id: string; revision: number }
  | { kind: 'photo'; action: PhotoDecision['action']; id: string; revision: number };

function actionKey({ kind, action }: Pick<Decision, 'kind' | 'action'>) {
  if (action === 'reject') return kind === 'spot' ? 'rejectSpot' : 'rejectPhoto';
  if (action === 'restore') return kind === 'spot' ? 'restoreSpot' : 'restorePhoto';
  if (action === 'reopen') return kind === 'spot' ? 'reopenSpot' : 'reopenPhoto';
  return action === 'edit_coordinates' ? 'editCoordinates' : action;
}

export function decisionLabel(decision: Pick<Decision, 'kind' | 'action'>) {
  // The history may have an action that this version doesn't know.
  return i18n.t(`moderation.actions.${actionKey(decision)}`, { defaultValue: decision.action });
}
