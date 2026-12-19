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

const maxTimerDelay = 2_147_483_647;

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
  protected readonly currentSurvey = computed(() =>
    this.survey.hasValue() ? this.survey.value() : null,
  );
  protected readonly active = signal(false);
  protected readonly live = signal<boolean | null>(null);
  protected readonly liveRetry = linkedSignal({ source: this.id, computation: () => 0 });
  private readonly liveId = computed(() => (this.active() ? this.currentSurvey()?.id : undefined));
  private readonly updates = linkedSignal({
    source: this.id,
    computation: (): ReadonlyMap<string, Question> => new Map(),
  });
  protected readonly resultQuestions = computed<Survey['questions'] | null>(() => {
    const survey = this.currentSurvey();
    if (!survey) return null;

    const [first, ...rest] = survey.questions;
    return [this.latestQuestion(first), ...rest.map((question) => this.latestQuestion(question))];
  });

  protected readonly selections = linkedSignal({
    source: this.id,
    computation: () => new Map<string, Set<string>>(),
  });
  protected readonly voteState = linkedSignal({
    source: this.id,
    computation: (): VoteState => 'idle',
  });
  protected readonly locked = computed(
    () => !this.active() || this.survey.isLoading() || this.voteState() === 'submitting',
  );
  readonly submission = computed(() => {
    const survey = this.currentSurvey();
    return survey && !this.locked() ? this.buildSubmission(survey) : null;
  });

  constructor() {
    effect((onCleanup) => {
      const survey = this.currentSurvey();
      onCleanup(this.watchDeadline(survey));
    });

    effect((onCleanup) => {
      const id = this.liveId();
      this.live.set(null);
      if (id) onCleanup(this.watchResults(id));
    });
  }

  private watchDeadline(survey: Survey | null): () => void {
    let timer: ReturnType<typeof setTimeout>;
    const refreshStatus = () => {
      const now = Date.now();
      const active = !!survey && isActive(survey, now);
      this.active.set(active);
      if (!active || !survey.endDate) return;
      const remaining = Date.parse(survey.endDate) - now;
      timer = setTimeout(refreshStatus, Math.min(remaining, maxTimerDelay));
    };
    refreshStatus();
    return () => clearTimeout(timer);
  }

  private watchResults(id: string): () => void {
    return this.surveyService.watchResults(
      id,
      (results) => this.updates.set(results),
      (live) => this.live.set(live),
      this.liveRetry() > 0,
    );
  }

  private latestQuestion(question: Question): Question {
    const update = this.updates().get(question.id);
    return update && update.submissionCount > question.submissionCount ? update : question;
  }

  private getSurveyForVoting(): Survey | null {
    const survey = this.currentSurvey();
    if (!survey || this.locked()) return null;
    return isActive(survey, Date.now()) ? survey : null;
  }

  protected selectAnswer(question: Question, optionId: string, checked: boolean): void {
    if (!this.getSurveyForVoting()) return;

    const selected = new Set(this.selections().get(question.id));
    if (!question.allowMultiple) selected.clear();
    if (checked) selected.add(optionId);
    else selected.delete(optionId);

    this.selections.update((current) => new Map(current).set(question.id, selected));
    this.voteState.set('idle');
  }

  private selectedAnswer(question: Question): SelectedAnswer | null {
    const questionId = question.id;
    const ids = Array.from(this.selections().get(questionId) ?? []);
    if (ids.length === 1) return { questionId, selectedOptionIds: [ids[0]] };
    if (!question.allowMultiple || !hasValidAnswerCount(ids)) return null;
    return { questionId, selectedOptionIds: ids };
  }

  private buildSubmission(survey: Survey): SurveySubmission | null {
    const answers: SelectedAnswer[] = [];
    for (const question of survey.questions) {
      const answer = this.selectedAnswer(question);
      if (!answer) return null;
      answers.push(answer);
    }

    const [first, ...rest] = answers;
    return first ? { surveyId: survey.id, answers: [first, ...rest] } : null;
  }

  protected async submitVote(): Promise<void> {
    const survey = this.getSurveyForVoting();
    const submission = this.submission();
    if (!survey || !submission) return;

    this.voteState.set('submitting');
    try {
      await this.surveyService.submitSurvey(submission);
    } catch (error) {
      if (this.currentSurvey() === survey) this.handleVoteError(error);
      return;
    }
    if (this.currentSurvey() === survey) this.finishVote();
  }

  private handleVoteError(error: unknown): void {
    if (!(error instanceof Error) || !('code' in error) || error.code !== '22023') {
      this.voteState.set('uncertain');
      return;
    }
    if (error.message === 'This survey has ended.') {
      this.active.set(false);
      this.voteState.set('ended');
      return;
    }
    this.voteState.set('rejected');
  }

  private finishVote(): void {
    this.selections.set(new Map());
    this.voteState.set('submitted');
    this.survey.reload();
  }

  protected openCreatedSurvey(id: string): void {
    this.createdSurveyId.set(null);
    void this.router.navigate(['/survey', id]);
  }
}
