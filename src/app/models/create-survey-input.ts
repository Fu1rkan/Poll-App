import type { AnswerOptions } from './answer-option';

export interface CreateSurveyInput {
  title: string;
  description?: string | null;
  category: string;
  endDate?: string | null;
  questions: readonly [CreateQuestionInput, ...CreateQuestionInput[]];
}

export interface CreateQuestionInput {
  questionText: string;
  options: AnswerOptions<string>;
  allowMultiple?: boolean;
}
