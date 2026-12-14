import { registerStrings } from '@/core/i18n';

import { quizEn } from './en';

export const QUIZ = 'quiz';

registerStrings(QUIZ, { en: quizEn });

declare module 'i18next' {
  interface ResourceNamespaceMap {
    quiz: typeof quizEn;
  }
}
