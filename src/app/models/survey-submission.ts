import type { AnswerOptions } from './answer-option';

export interface SurveySubmission {
  surveyId: string;
  answers: readonly [SelectedAnswer, ...SelectedAnswer[]];
}

export interface SelectedAnswer {
  questionId: string;
  selectedOptionIds: readonly [string] | AnswerOptions<string>;
}
