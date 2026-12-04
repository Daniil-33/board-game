import ru from './locales/ru.json';
import en from './locales/en.json';
import { i18n } from '../../shared/i18n/index';

/** Register debug journal copy with the lazy game screen. */
export function registerDebugEventLocales(): void {
  i18n.global.mergeLocaleMessage('ru', ru);
  i18n.global.mergeLocaleMessage('en', en);
}
