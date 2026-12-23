import type { en } from '../i18n/locales/en';

export type ExportErrorKey = Extract<keyof typeof en, `print.error.${string}`>;

export class ExportError extends Error {
  readonly key: ExportErrorKey;
  readonly values?: Record<string, string>;

  constructor(key: ExportErrorKey, values?: Record<string, string>) {
    super(key);
    this.key = key;
    this.values = values;
  }
}
