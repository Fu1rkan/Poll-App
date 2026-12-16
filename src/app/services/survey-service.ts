import { inject, Injectable } from '@angular/core';
import type { Question } from '../models/question';
import type { Survey } from '../models/survey';
import { SupabaseService } from './supabase-service';

@Injectable({ providedIn: 'root' })
export class SurveyService {
  private readonly client = inject(SupabaseService).client;

  async getSurveys(abortSignal: AbortSignal): Promise<Survey[]> {
    const { data } = await this.client
      .from('surveys')
      .select('*, questions(*)')
      .abortSignal(abortSignal)
      .throwOnError();

    return data.map((survey): Survey => {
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
    });
  }
}
