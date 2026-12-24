import { submissionError, type PhotoStatus, type SpotStatus } from '@bike-parking/contracts';

export const spotLabels: Record<SpotStatus, string> = {
  pending: 'На проверке',
  published: 'Опубликовано',
  rejected: 'Отклонено',
  archived: 'В архиве',
};

export const photoLabels: Record<PhotoStatus, string> = {
  pending: 'На проверке',
  approved: 'Одобрено',
  rejected: 'Отклонено',
  removed: 'Скрыто',
};

export const submissionMessages: Record<string, string> = {
  [submissionError.accountInactive]: 'Аккаунт не может отправлять парковки.',
  [submissionError.stalePosition]: 'Измерение устарело. Обновите местоположение и отправьте снова.',
  [submissionError.inaccuratePosition]: 'Точность ниже нужной. Попробуйте измерить местоположение на открытом месте.',
  [submissionError.offsetTooFar]: 'Маркер дальше 75 м от измеренной позиции. Приблизьте его или обновите местоположение.',
  [submissionError.photoRequired]: 'Сделайте хотя бы один снимок.',
  [submissionError.tooManyPhotos]: 'Можно отправить до трёх снимков.',
  [submissionError.uploadTooLarge]: 'Размер одного снимка не должен превышать 12 МиБ. Переснимите фото.',
  [submissionError.uploadTimedOut]: 'Загрузка заняла слишком много времени. Проверьте подключение и повторите.',
  [submissionError.invalidPhoto]: 'Файл снимка повреждён. Переснимите фото.',
  [submissionError.unsupportedPhoto]: 'Поддерживаются одиночные снимки JPEG и PNG.',
  [submissionError.photoDimensions]: 'Размеры снимка вне допустимого диапазона. Переснимите фото.',
  [submissionError.rateLimited]: 'Слишком много попыток отправки. Повторите позже.',
  [submissionError.inProgress]: 'Заявка ещё обрабатывается. Повторите через несколько секунд.',
  [submissionError.busy]: 'Сервер обрабатывает другие снимки. Повторите через несколько секунд.',
  [submissionError.storageUnavailable]: 'Снимки не удалось сохранить. Повторите позже.',
};
