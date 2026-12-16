import { Component, computed } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { interval, map } from 'rxjs';
import { Header } from '../../components/header/header';
import { Hero } from '../../components/hero/hero';
import { HighlightCard } from '../../components/highlight-card/highlight-card';
import { SurveyList } from '../../components/survey-list/survey-list';
import type { Survey } from '../../models/survey';
import { createSampleSurveys } from './sample-surveys';

@Component({
  imports: [Header, Hero, HighlightCard, SurveyList],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  private readonly surveys = createSampleSurveys();
  protected readonly now = toSignal(interval(60_000).pipe(map(() => Date.now())), {
    initialValue: Date.now(),
  });
  protected readonly activeSurveys = computed(() =>
    this.surveys.filter((survey) => isActive(survey, this.now())),
  );
  protected readonly endingSoonSurveys = computed(() =>
    getEndingSoonSurveys(this.surveys, this.now()),
  );
}

function isActive(survey: Survey, now: number): boolean {
  return survey.endDate === null || Date.parse(survey.endDate) > now;
}

export function getEndingSoonSurveys(surveys: readonly Survey[], now: number): Survey[] {
  return surveys
    .filter(
      (survey): survey is Survey & { endDate: string } =>
        survey.endDate !== null && isActive(survey, now),
    )
    .sort((a, b) => Date.parse(a.endDate) - Date.parse(b.endDate))
    .slice(0, 3);
}
