import type { AnswerOptions } from './answer-option';
import type { SurveyCategory } from './survey-category';

export interface CreateSurveyInput {
  title: string;
  description?: string | null;
  category: SurveyCategory;
  endDate?: string | null;
  questions: readonly [CreateQuestionInput, ...CreateQuestionInput[]];
}

export interface CreateQuestionInput {
  questionText: string;
  options: AnswerOptions<string>;
  allowMultiple?: boolean;
}
