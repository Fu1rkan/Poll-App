import type { Question } from './question';

export type SurveyStatus = 'active' | 'past';
export type SurveySummary = Pick<Survey, 'id' | 'title' | 'category' | 'endDate'>;

/** Treats surveys as active until their deadline or indefinitely if none is set. */
export function isActive(survey: SurveySummary, now: number): boolean {
  return survey.endDate === null || Date.parse(survey.endDate) > now;
}

/** Rounds partial days up and returns zero for past or missing deadlines. */
export function getRemainingDays(endDate: string | null, now: number): number {
  if (!endDate) return 0;

  const millisecondsPerDay = 86_400_000;
  return Math.max(0, Math.ceil((Date.parse(endDate) - now) / millisecondsPerDay));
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
