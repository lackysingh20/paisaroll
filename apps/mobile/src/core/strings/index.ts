import { registerStrings } from '../i18n';
import { shellEn } from './en';

export const SHELL = 'shell';

registerStrings(SHELL, { en: shellEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    shell: typeof shellEn;
  }
}
