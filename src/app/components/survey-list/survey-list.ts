import { Component, computed, input, output } from '@angular/core';
import type { SurveyStatus, SurveySummary } from '../../models/survey';
import type { SurveyCategory } from '../../models/survey-category';
import { SurveyCard } from '../survey-card/survey-card';

@Component({
  imports: [SurveyCard],
  selector: 'app-survey-list',
  styleUrl: './survey-list.scss',
  templateUrl: './survey-list.html',
})
export class SurveyList {
  readonly surveys = input.required<readonly SurveySummary[]>();
  readonly status = input<SurveyStatus>('active');
  readonly category = input<SurveyCategory | null>(null);
  readonly now = input(Date.now());
  readonly surveySelected = output<string>();

  protected readonly emptyMessage = computed(() => {
    const category = this.category();
    return category
      ? `No ${this.status()} surveys in ${category}.`
      : `No ${this.status()} surveys available.`;
  });
}
