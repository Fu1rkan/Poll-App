import { Component, input, output } from '@angular/core';
import type { Survey } from '../../models/survey';
import { SurveyCard } from '../survey-card/survey-card';

@Component({
  imports: [SurveyCard],
  selector: 'app-survey-list',
  styleUrl: './survey-list.scss',
  templateUrl: './survey-list.html',
})
export class SurveyList {
  readonly surveys = input.required<readonly Survey[]>();
  readonly now = input(Date.now());
  readonly surveySelected = output<string>();
}
