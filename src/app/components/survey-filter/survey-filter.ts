import { Component, model } from '@angular/core';
import type { SurveyStatus } from '../../models/survey';
import { surveyCategories, type SurveyCategory } from '../../models/survey-category';
import { Dropdown } from '../dropdown/dropdown';

@Component({
  imports: [Dropdown],
  selector: 'app-survey-filter',
  styleUrl: './survey-filter.scss',
  templateUrl: './survey-filter.html',
})
export class SurveyFilter {
  readonly status = model.required<SurveyStatus>();
  readonly category = model<SurveyCategory | null>(null);

  private readonly categories = Object.values(surveyCategories);
  protected readonly categoryOptions = ['All Surveys', ...this.categories];

  protected selectCategory(value: string): void {
    this.category.set(this.categories.find((category) => category === value) ?? null);
  }
}
