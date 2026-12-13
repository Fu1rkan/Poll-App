import type { AnswerOption, AnswerOptions } from './answer-option';

export interface Question {
  id: string;
  surveyId: string;
  questionText: string;
  options: AnswerOptions<AnswerOption>;
  allowMultiple: boolean;
  position: number;
  submissionCount: number;
}
