import { inject, Injectable } from '@angular/core';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { CreateSurveyInput } from '../models/create-survey-input';
import type { QuestionRow, SurveyRow } from '../models/database';
import type { Question } from '../models/question';
import type { Survey, SurveySummary } from '../models/survey';
import type { SurveySubmission } from '../models/survey-submission';
import { SupabaseService } from './supabase-service';

const REALTIME_BATCH_DELAY_MS = 80;

type StopWatching = (reason?: 'expired') => void;

interface ResultWatch {
  surveyId: string;
  onResults: (results: ReadonlyMap<string, Question>) => void;
  onLiveChange: (live: boolean) => void;
  controller: AbortController;
  latest: Map<string, Question>;
  version: number;
  timer?: ReturnType<typeof setTimeout>;
}

@Injectable({ providedIn: 'root' })
export class SurveyService {
  private readonly client = inject(SupabaseService).client;
  private channelNumber = 0;

  /** Tracks live results for one survey independently of other subscriptions. */
  watchResults(
    surveyId: string,
    onResults: (results: ReadonlyMap<string, Question>) => void,
    onLiveChange: (live: boolean) => void,
  ): StopWatching {
    return this.subscribeToQuestions({
      surveyId,
      onResults,
      onLiveChange,
      controller: new AbortController(),
      latest: new Map(),
      version: 0,
    });
  }

  /** Listens only for changes to questions in the selected survey. */
  private subscribeToQuestions(watch: ResultWatch): StopWatching {
    const { surveyId } = watch;
    const channel = this.client.channel(`survey:${surveyId}:${++this.channelNumber}`, {
      config: { postgres_changes_options: { wait: true } },
    });
    channel
      .on<QuestionRow>(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'questions', filter: `survey_id=eq.${surveyId}` },
        ({ new: row }) => this.queueQuestion(watch, row),
      )
      .subscribe((status) => this.handleConnection(watch, status));
    return (reason) => this.stopWatching(watch, channel, reason === 'expired');
  }

  /** Marks results as offline on interruption and refreshes them on every connection. */
  private handleConnection(watch: ResultWatch, status: string): void | Promise<void> {
    if (watch.controller.signal.aborted) return;
    watch.version++;
    if (status === 'SUBSCRIBED') return this.synchronize(watch, watch.version);
    watch.onLiveChange(false);
  }

  /** Retrieves votes missed before the initial connection or during an outage. */
  private async synchronize(watch: ResultWatch, version: number): Promise<void> {
    const { signal } = watch.controller;
    const { data, error } = await this.client
      .from('questions')
      .select('*')
      .eq('survey_id', watch.surveyId)
      .abortSignal(signal);

    if (signal.aborted || version !== watch.version) return;
    if (error || !data?.length) return watch.onLiveChange(false);
    data.forEach((row) => this.queueQuestion(watch, row));
    watch.onLiveChange(true);
  }

  /** Groups incoming vote updates and keeps the latest counts for each question. */
  private queueQuestion(watch: ResultWatch, row: QuestionRow): void {
    if (watch.controller.signal.aborted || row.survey_id !== watch.surveyId) return;
    const previous = watch.latest.get(row.id);
    if (previous && previous.submissionCount >= row.submission_count) return;

    watch.latest.set(row.id, mapQuestion(row));
    watch.timer ??= setTimeout(() => this.flushResults(watch), REALTIME_BATCH_DELAY_MS);
  }

  /** Delivers the latest counts once per pending batch. */
  private flushResults(watch: ResultWatch): void {
    if (watch.timer === undefined) return;
    watch.timer = undefined;
    watch.onResults(new Map(watch.latest));
  }

  /** Preserves the final batch on expiry and discards it when leaving the survey. */
  private stopWatching(watch: ResultWatch, channel: RealtimeChannel, expired: boolean): void {
    if (watch.controller.signal.aborted) return;
    clearTimeout(watch.timer);
    if (expired) this.flushResults(watch);
    watch.controller.abort();
    void this.client.removeChannel(channel);
  }

  /** Distinguishes expired surveys and rejected votes from unconfirmed outcomes. */
  static getVoteErrorState(error: unknown): 'ended' | 'rejected' | 'uncertain' {
    if (!error || typeof error !== 'object' || !('code' in error)) return 'uncertain';

    switch (error.code) {
      case 'PS001':
        return 'ended';
      case 'PS002':
      case '22023':
        return 'rejected';
      default:
        return 'uncertain';
    }
  }

  /** Submits a vote without retries and verifies which survey received it. */
  async submitSurvey(submission: SurveySubmission): Promise<Survey['id']> {
    const { data } = await this.client
      .rpc('submit_survey', { p_submission: submission })
      .retry(false)
      .throwOnError();

    if (data !== submission.surveyId) {
      throw new Error('The vote could not be confirmed.');
    }
    return data;
  }

  /** Publishes the survey and its questions together and returns the survey ID. */
  async createSurvey(survey: CreateSurveyInput): Promise<Survey['id']> {
    const { data } = await this.client
      .rpc('create_survey', { p_survey: survey })
      .retry(false)
      .throwOnError();

    if (typeof data !== 'string' || !data.trim()) {
      throw new Error('The survey ID is missing.');
    }
    return data;
  }

  /** Loads only the survey fields needed for the home page. */
  async getSurveys(abortSignal: AbortSignal): Promise<SurveySummary[]> {
    const { data } = await this.client
      .from('surveys')
      .select('id, title, category, end_date')
      .abortSignal(abortSignal)
      .throwOnError();

    return data.map(mapSurveySummary);
  }

  /** Loads a survey with its questions or returns null for an invalid or unknown ID. */
  async getSurveyById(id: string, abortSignal: AbortSignal): Promise<Survey | null> {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return null;

    const { data } = await this.client
      .from('surveys')
      .select('*, questions(*)')
      .eq('id', id)
      .abortSignal(abortSignal)
      .maybeSingle()
      .throwOnError();

    return data ? mapSurvey(data) : null;
  }
}

/** Converts a database row into the question model used for voting and results. */
function mapQuestion(question: QuestionRow): Question {
  return {
    id: question.id,
    surveyId: question.survey_id,
    questionText: question.question_text,
    options: question.options,
    allowMultiple: question.allow_multiple,
    position: question.position,
    submissionCount: question.submission_count,
  };
}

/** Extracts the survey details shared by list cards and highlights. */
function mapSurveySummary(
  survey: Pick<SurveyRow, 'id' | 'title' | 'category' | 'end_date'>,
): SurveySummary {
  return {
    id: survey.id,
    title: survey.title,
    category: survey.category,
    endDate: survey.end_date,
  };
}

/** Restores the intended question order and rejects surveys without questions. */
function mapSurvey(survey: SurveyRow & { questions: QuestionRow[] }): Survey {
  const [first, ...rest] = survey.questions
    .map(mapQuestion)
    .sort((a, b) => a.position - b.position);
  if (!first) throw new Error('A survey must have at least one question.');

  return {
    ...mapSurveySummary(survey),
    description: survey.description,
    createdAt: survey.created_at,
    questions: [first, ...rest],
  };
}
