const reasonLabels: Record<string, string> = {
  new_submission: 'Новая парковка',
  possible_duplicate: 'Возможный дубликат',
  mocked_position: 'Позиция отмечена как имитированная',
};

export function reviewReason(reason: string) {
  return reasonLabels[reason] ?? 'Ручная проверка';
}

export const actionLabels = {
  publish: 'Опубликовать парковку',
  rejectSpot: 'Отклонить парковку',
  archive: 'Архивировать парковку',
  edit_coordinates: 'Исправить координаты',
  approve: 'Одобрить фото',
  rejectPhoto: 'Отклонить фото',
  hide: 'Скрыть фото',
};
