import { inject, Injectable } from '@angular/core';
import type { CreateSurveyInput } from '../models/create-survey-input';
import type { QuestionRow, SurveyRow } from '../models/database';
import type { Question } from '../models/question';
import type { Survey } from '../models/survey';
import type { SurveySubmission } from '../models/survey-submission';
import { SupabaseService } from './supabase-service';

@Injectable({ providedIn: 'root' })
export class SurveyService {
  private readonly client = inject(SupabaseService).client;
  private channelNumber = 0;

  watchResults(
    surveyId: string,
    onResults: (results: ReadonlyMap<string, Question>) => void,
    onLiveChange: (live: boolean) => void,
    syncOnJoin = false,
  ): () => void {
    const controller = new AbortController();
    const latest = new Map<string, Question>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let needsSync = syncOnJoin;
    let connection = 0;

    const queue = (row: QuestionRow) => {
      if (controller.signal.aborted || row.survey_id !== surveyId) return;
      const previous = latest.get(row.id);
      if (previous && previous.submissionCount >= row.submission_count) return;
      latest.set(row.id, mapQuestion(row));
      timer ??= setTimeout(() => {
        timer = undefined;
        onResults(new Map(latest));
      }, 80);
    };

    // A previous channel can still be leaving when the same survey is reopened.
    const channel = this.client
      .channel(`survey:${surveyId}:${++this.channelNumber}`, {
        config: { postgres_changes_options: { wait: true } },
      })
      .on<QuestionRow>(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'questions',
          filter: `survey_id=eq.${surveyId}`,
        },
        ({ new: row }) => queue(row),
      )
      .subscribe(async (status) => {
        if (controller.signal.aborted) return;
        const current = ++connection;
        if (status !== 'SUBSCRIBED') {
          needsSync = true;
          onLiveChange(false);
          return;
        }
        if (needsSync) {
          const { data, error } = await this.client
            .from('questions')
            .select('*')
            .eq('survey_id', surveyId)
            .abortSignal(controller.signal);
          if (controller.signal.aborted || current !== connection) return;
          if (error || !data?.length) {
            onLiveChange(false);
            return;
          }
          data.forEach(queue);
        }
        needsSync = true;
        onLiveChange(true);
      });

    return () => {
      controller.abort();
      clearTimeout(timer);
      void this.client.removeChannel(channel);
    };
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

  async getSurveys(abortSignal: AbortSignal): Promise<Survey[]> {
    const { data } = await this.client
      .from('surveys')
      .select('*, questions(*)')
      .abortSignal(abortSignal)
      .throwOnError();

    return data.map(mapSurvey);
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

function mapSurvey(survey: SurveyRow & { questions: QuestionRow[] }): Survey {
  const [first, ...rest] = survey.questions
    .map(mapQuestion)
    .sort((a, b) => a.position - b.position);

  if (!first) {
    throw new Error('A survey must have at least one question.');
  }

  return {
    id: survey.id,
    title: survey.title,
    description: survey.description,
    category: survey.category,
    createdAt: survey.created_at,
    endDate: survey.end_date,
    questions: [first, ...rest],
  };
}
