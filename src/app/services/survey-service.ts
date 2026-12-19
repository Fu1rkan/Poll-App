import { inject, Injectable } from '@angular/core';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { CreateSurveyInput } from '../models/create-survey-input';
import type { QuestionRow, SurveyRow } from '../models/database';
import type { Question } from '../models/question';
import type { Survey, SurveySummary } from '../models/survey';
import type { SurveySubmission } from '../models/survey-submission';
import { SupabaseService } from './supabase-service';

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

  watchResults(
    surveyId: string,
    onResults: (results: ReadonlyMap<string, Question>) => void,
    onLiveChange: (live: boolean) => void,
  ): () => void {
    return this.subscribeToQuestions({
      surveyId,
      onResults,
      onLiveChange,
      controller: new AbortController(),
      latest: new Map(),
      version: 0,
    });
  }

  private subscribeToQuestions(watch: ResultWatch): () => void {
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
    return () => this.stopWatching(watch, channel);
  }

  private handleConnection(watch: ResultWatch, status: string): void | Promise<void> {
    if (watch.controller.signal.aborted) return;
    watch.version++;
    if (status === 'SUBSCRIBED') return this.synchronize(watch, watch.version);
    watch.onLiveChange(false);
  }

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

  private queueQuestion(watch: ResultWatch, row: QuestionRow): void {
    if (watch.controller.signal.aborted || row.survey_id !== watch.surveyId) return;
    const previous = watch.latest.get(row.id);
    if (previous && previous.submissionCount >= row.submission_count) return;

    watch.latest.set(row.id, mapQuestion(row));
    watch.timer ??= setTimeout(() => {
      watch.timer = undefined;
      watch.onResults(new Map(watch.latest));
    }, 80);
  }

  private stopWatching(watch: ResultWatch, channel: RealtimeChannel): void {
    if (watch.controller.signal.aborted) return;
    watch.controller.abort();
    clearTimeout(watch.timer);
    void this.client.removeChannel(channel);
  }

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

  async getSurveys(abortSignal: AbortSignal): Promise<SurveySummary[]> {
    const { data } = await this.client
      .from('surveys')
      .select('id, title, category, end_date')
      .abortSignal(abortSignal)
      .throwOnError();

    return data.map(mapSurveySummary);
  }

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
