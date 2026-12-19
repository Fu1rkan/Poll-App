import { Component, computed, input, output } from '@angular/core';
import { getRemainingDays, type SurveySummary } from '../../models/survey';

@Component({
  selector: 'app-highlight-card',
  styleUrl: './highlight-card.scss',
  templateUrl: './highlight-card.html',
})
export class HighlightCard {
  readonly survey = input.required<SurveySummary>();
  readonly now = input(Date.now());
  readonly surveySelected = output<string>();

  protected readonly daysRemaining = computed(() =>
    getRemainingDays(this.survey().endDate, this.now()),
  );
}
