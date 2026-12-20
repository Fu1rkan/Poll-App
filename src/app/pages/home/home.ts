import { Component, computed, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { interval, map } from 'rxjs';
import { ConfirmationOverlay } from '../../components/confirmation-overlay/confirmation-overlay';
import { CreateSurveyDialog } from '../../components/create-survey-dialog/create-survey-dialog';
import { Header } from '../../components/header/header';
import { Hero } from '../../components/hero/hero';
import { HighlightCard } from '../../components/highlight-card/highlight-card';
import { SurveyFilter } from '../../components/survey-filter/survey-filter';
import { SurveyList } from '../../components/survey-list/survey-list';
import { isActive, type SurveyStatus, type SurveySummary } from '../../models/survey';
import type { SurveyCategory } from '../../models/survey-category';
import { SurveyService } from '../../services/survey-service';

const SURVEY_REFRESH_INTERVAL_MS = 60_000;
const MAX_HIGHLIGHT_SURVEYS = 3;

@Component({
  imports: [
    Header,
    Hero,
    CreateSurveyDialog,
    ConfirmationOverlay,
    HighlightCard,
    SurveyFilter,
    SurveyList,
  ],
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  private readonly surveyService = inject(SurveyService);
  private readonly router = inject(Router);
  protected readonly creatingSurvey = signal(false);
  protected readonly createdSurveyId = signal<SurveySummary['id'] | null>(null);
  protected readonly surveys = resource({
    loader: ({ abortSignal }) => this.surveyService.getSurveys(abortSignal),
    defaultValue: [],
  });
  protected readonly now = toSignal(
    interval(SURVEY_REFRESH_INTERVAL_MS).pipe(map(() => Date.now())),
    { initialValue: Date.now() },
  );
  protected readonly surveyStatus = signal<SurveyStatus>('active');
  protected readonly categoryFilters = {
    active: signal<SurveyCategory | null>(null),
    past: signal<SurveyCategory | null>(null),
  };
  protected readonly selectedCategory = computed(() => this.categoryFilters[this.surveyStatus()]());
  protected readonly filteredSurveys = computed(() => {
    const now = this.now();
    const showActive = this.surveyStatus() === 'active';
    const category = this.selectedCategory();
    return this.surveys
      .value()
      .filter(
        (survey) =>
          isActive(survey, now) === showActive &&
          (category === null || survey.category === category),
      );
  });
  protected readonly endingSoonSurveys = computed(() =>
    getEndingSoonSurveys(this.surveys.value(), this.now()),
  );

  /** Opens the detail page for a selected or newly published survey. */
  protected openSurvey(id: SurveySummary['id']): void {
    void this.router.navigate(['/survey', id]);
  }
}

/** Selects up to three active surveys with the nearest deadlines, earliest first. */
export function getEndingSoonSurveys(
  surveys: readonly SurveySummary[],
  now: number,
): SurveySummary[] {
  return surveys
    .filter(
      (survey): survey is SurveySummary & { endDate: string } =>
        survey.endDate !== null && isActive(survey, now),
    )
    .sort((a, b) => Date.parse(a.endDate) - Date.parse(b.endDate))
    .slice(0, MAX_HIGHLIGHT_SURVEYS);
}
