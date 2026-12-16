import { Component, computed, input, output } from '@angular/core';
import type { Survey } from '../../models/survey';

@Component({
  selector: 'app-highlight-card',
  styleUrl: './highlight-card.scss',
  templateUrl: './highlight-card.html',
})
export class HighlightCard {
  readonly survey = input.required<Survey>();
  readonly now = input(Date.now());
  readonly surveySelected = output<string>();

  protected readonly daysRemaining = computed(() => {
    const endDate = this.survey().endDate;
    if (!endDate) return 0;

    return Math.max(0, Math.ceil((Date.parse(endDate) - this.now()) / 86_400_000));
  });
}
