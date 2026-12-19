import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, linkedSignal, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ConfirmationOverlay } from '../../components/confirmation-overlay/confirmation-overlay';
import { CreateSurveyDialog } from '../../components/create-survey-dialog/create-survey-dialog';
import { Header } from '../../components/header/header';
import { SurveyResults } from '../../components/survey-results/survey-results';
import type { Question } from '../../models/question';
import { isActive, type Survey } from '../../models/survey';
import type { SelectedAnswer, SurveySubmission } from '../../models/survey-submission';
import { SurveyService } from '../../services/survey-service';
import { hasValidAnswerCount } from '../../validators/survey-validators';

type VoteState = 'idle' | 'submitting' | 'submitted' | 'ended' | 'rejected' | 'uncertain';

@Component({
  imports: [Header, RouterLink, DatePipe, CreateSurveyDialog, ConfirmationOverlay, SurveyResults],
  selector: 'app-survey-detail',
  styleUrl: './survey-detail.scss',
  templateUrl: './survey-detail.html',
})
export class SurveyDetail {
  private readonly router = inject(Router);
  protected readonly creatingSurvey = signal(false);
  protected readonly createdSurveyId = signal<string | null>(null);
  protected readonly letters = 'ABCDEF';
  private readonly surveyService = inject(SurveyService);
  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
  );
  protected readonly survey = resource({
    params: this.id,
    loader: ({ params, abortSignal }) => this.surveyService.getSurveyById(params, abortSignal),
  });
  protected readonly selections = linkedSignal({
    source: this.id,
    computation: () => new Map<string, Set<string>>(),
  });
  protected readonly active = signal(false);
  protected readonly live = signal<boolean | null>(null);
  protected readonly liveRetry = linkedSignal({ source: this.id, computation: () => 0 });
  private readonly liveId = computed(() =>
    this.active() && this.survey.hasValue() ? this.survey.value()?.id : undefined,
  );
  private readonly updates = linkedSignal({
    source: this.id,
    computation: (): ReadonlyMap<string, Question> => new Map(),
  });
  protected readonly resultQuestions = computed<Survey['questions'] | null>(() => {
    const survey = this.survey.hasValue() ? this.survey.value() : null;
    if (!survey) return null;

    // A refresh after submitting and a Realtime batch can arrive in either order.
    const [first, ...rest] = survey.questions;
    const latest = (question: Question) => {
      const update = this.updates().get(question.id);
      return update && update.submissionCount > question.submissionCount ? update : question;
    };
    return [latest(first), ...rest.map(latest)];
  });
  protected readonly voteState = linkedSignal({
    source: this.id,
    computation: (): VoteState => 'idle',
  });
  protected readonly locked = computed(
    () => !this.active() || this.survey.isLoading() || this.voteState() === 'submitting',
  );

  readonly submission = computed<SurveySubmission | null>(() => {
    const survey = this.survey.hasValue() ? this.survey.value() : null;
    if (!survey || this.locked()) return null;

    const answers: SelectedAnswer[] = [];
    for (const question of survey.questions) {
      const ids = [...(this.selections().get(question.id) ?? [])];
      if (ids.length === 1) {
        answers.push({ questionId: question.id, selectedOptionIds: [ids[0]] });
      } else if (question.allowMultiple && hasValidAnswerCount(ids)) {
        answers.push({ questionId: question.id, selectedOptionIds: ids });
      } else {
        return null;
      }
    }

    const [first, ...rest] = answers;
    return first ? { surveyId: survey.id, answers: [first, ...rest] } : null;
  });

  constructor() {
    effect((onCleanup) => {
      const id = this.liveId();
      this.live.set(null);
      if (id) {
        onCleanup(
          this.surveyService.watchResults(
            id,
            (results) => this.updates.set(results),
            (live) => this.live.set(live),
            this.liveRetry() > 0,
          ),
        );
      }
    });

    effect((onCleanup) => {
      const survey = this.survey.hasValue() ? this.survey.value() : null;
      let timer: ReturnType<typeof setTimeout>;
      const updateStatus = () => {
        const now = Date.now();
        const active = !!survey && isActive(survey, now);
        this.active.set(active);
        if (active && survey?.endDate) {
          const remaining = Date.parse(survey.endDate) - now;
          timer = setTimeout(updateStatus, Math.min(remaining, 2_147_483_647));
        }
      };
      updateStatus();
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected selectAnswer(question: Question, optionId: string, checked: boolean): void {
    const survey = this.survey.value();
    if (this.locked() || !survey || !isActive(survey, Date.now())) return;

    this.voteState.set('idle');
    const ids = new Set(question.allowMultiple ? this.selections().get(question.id) : []);
    if (checked) ids.add(optionId);
    else ids.delete(optionId);
    this.selections.update((current) => new Map(current).set(question.id, ids));
  }

  protected async submitVote(): Promise<void> {
    const submission = this.submission();
    const survey = this.survey.value();
    if (!submission || !survey || !isActive(survey, Date.now())) return;

    this.voteState.set('submitting');
    try {
      await this.surveyService.submitSurvey(submission);
    } catch (error) {
      if (!this.survey.hasValue() || this.survey.value() !== survey) return;
      if (error instanceof Error && 'code' in error && error.code === '22023') {
        if (error.message === 'This survey has ended.') {
          this.active.set(false);
          this.voteState.set('ended');
        } else {
          this.voteState.set('rejected');
        }
      } else {
        this.voteState.set('uncertain');
      }
      return;
    }

    if (!this.survey.hasValue() || this.survey.value() !== survey) return;
    this.selections.set(new Map());
    this.voteState.set('submitted');
    this.survey.reload();
  }

  protected openCreatedSurvey(id: string): void {
    this.createdSurveyId.set(null);
    void this.router.navigate(['/survey', id]);
  }
}
