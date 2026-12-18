import { Component, computed, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { interval, map } from 'rxjs';
import { ConfirmationOverlay } from '../../components/confirmation-overlay/confirmation-overlay';
import { CreateSurveyDialog } from '../../components/create-survey-dialog/create-survey-dialog';
import { Header } from '../../components/header/header';
import { Hero } from '../../components/hero/hero';
import { HighlightCard } from '../../components/highlight-card/highlight-card';
import { SurveyFilter } from '../../components/survey-filter/survey-filter';
import { SurveyList } from '../../components/survey-list/survey-list';
import type { Survey, SurveyStatus } from '../../models/survey';
import type { SurveyCategory } from '../../models/survey-category';
import { SurveyService } from '../../services/survey-service';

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
  protected readonly creatingSurvey = signal(false);
  protected readonly confirmationPending = signal(false);
  protected readonly createdSurveyId = signal<Survey['id'] | null>(null);
  protected readonly surveys = resource({
    params: this.createdSurveyId,
    loader: ({ abortSignal }) => this.surveyService.getSurveys(abortSignal),
    defaultValue: [],
  });
  protected readonly now = toSignal(interval(60_000).pipe(map(() => Date.now())), {
    initialValue: Date.now(),
  });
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

  protected onSurveyCreated(id: Survey['id']): void {
    this.createdSurveyId.set(id);
    this.confirmationPending.set(true);
  }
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
