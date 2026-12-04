import ru from './locales/ru.json';
import en from './locales/en.json';
import { i18n } from '../../shared/i18n/index';

/** Register only when the lazy debug panel chunk is loaded. */
export function registerDebugPanelLocales(): void {
  i18n.global.mergeLocaleMessage('ru', ru);
  i18n.global.mergeLocaleMessage('en', en);
}
