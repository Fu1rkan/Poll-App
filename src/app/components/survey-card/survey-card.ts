import { Component, computed, input, output } from '@angular/core';
import { getRemainingDays, type SurveySummary } from '../../models/survey';

@Component({
  selector: 'app-survey-card',
  styleUrl: './survey-card.scss',
  templateUrl: './survey-card.html',
})
export class SurveyCard {
  readonly survey = input.required<SurveySummary>();
  readonly now = input(Date.now());
  readonly surveySelected = output<string>();

  protected readonly daysRemaining = computed(() =>
    getRemainingDays(this.survey().endDate, this.now()),
  );
}
