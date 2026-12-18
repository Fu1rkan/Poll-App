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

function mapSurvey(survey: SurveyRow & { questions: QuestionRow[] }): Survey {
  const [first, ...rest] = survey.questions
    .map((question): Question => ({
      id: question.id,
      surveyId: question.survey_id,
      questionText: question.question_text,
      options: question.options,
      allowMultiple: question.allow_multiple,
      position: question.position,
      submissionCount: question.submission_count,
    }))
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
