import type { PhotoDecision, SpotDecision } from '@bike-parking/contracts';

const reasonLabels: Record<string, string> = {
  new_submission: 'Новая парковка',
  additional_photo: 'Новое фото к парковке',
  possible_duplicate: 'Возможный дубликат',
  import: 'Импорт из открытых данных',
  mocked_position: 'Позиция отмечена как имитированная',
};

export function reviewReason(reason: string) {
  return reasonLabels[reason] ?? 'Ручная проверка';
}

export const actionLabels = {
  publish: 'Опубликовать парковку',
  rejectSpot: 'Отклонить парковку',
  archive: 'Архивировать парковку',
  restoreSpot: 'Вернуть парковку из архива',
  reopenSpot: 'Вернуть парковку на проверку',
  edit_coordinates: 'Исправить координаты',
  approve: 'Одобрить фото',
  rejectPhoto: 'Отклонить фото',
  hide: 'Скрыть фото',
  restorePhoto: 'Вернуть фото',
  reopenPhoto: 'Вернуть фото на проверку',
};

export type Decision = { kind: 'spot'; action: SpotDecision['action']; id: string; revision: number }
  | { kind: 'photo'; action: PhotoDecision['action']; id: string; revision: number };

export function decisionLabel({ kind, action }: Pick<Decision, 'kind' | 'action'>) {
  if (action === 'reject') return actionLabels[kind === 'spot' ? 'rejectSpot' : 'rejectPhoto'];
  if (action === 'restore') return actionLabels[kind === 'spot' ? 'restoreSpot' : 'restorePhoto'];
  if (action === 'reopen') return actionLabels[kind === 'spot' ? 'reopenSpot' : 'reopenPhoto'];
  return actionLabels[action];
}
