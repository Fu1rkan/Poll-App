import type { Question } from './question';

export type SurveyStatus = 'active' | 'past';

export function isActive(survey: Survey, now: number): boolean {
  return survey.endDate === null || Date.parse(survey.endDate) > now;
}

export interface Survey {
  id: string;
  title: string;
  description: string | null;
  category: string;
  createdAt: string;
  endDate: string | null;
  questions: readonly [Question, ...Question[]];
}
