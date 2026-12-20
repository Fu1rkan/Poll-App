import { Component, computed, input, output, signal } from '@angular/core';
import type { Survey } from '../../models/survey';

@Component({
  selector: 'app-survey-results',
  styleUrl: './survey-results.scss',
  templateUrl: './survey-results.html',
})
export class SurveyResults {
  readonly questions = input.required<Survey['questions']>();
  readonly active = input.required<boolean>();
  readonly live = input.required<boolean | null>();
  readonly retry = output<void>();
  protected readonly expanded = signal(false);
  protected readonly letters = 'ABCDEF';
  protected readonly hasAnswers = computed(() =>
    this.questions().some((question) => question.submissionCount > 0),
  );

  /** Returns the rounded percentage of submissions that include this option. */
  protected percentage(votes: number, submissionCount: number): number {
    return submissionCount ? Math.round((votes / submissionCount) * 100) : 0;
  }
}
