import type { Question } from './question';

export type SurveyStatus = 'active' | 'past';

export interface Survey {
  id: string;
  title: string;
  description: string | null;
  category: string;
  createdAt: string;
  endDate: string | null;
  questions: readonly [Question, ...Question[]];
}
