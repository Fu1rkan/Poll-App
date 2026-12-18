import type { CreateSurveyInput } from './create-survey-input';
import type { Question } from './question';
import type { Survey } from './survey';
import type { SurveySubmission } from './survey-submission';

export type SurveyRow = Pick<Survey, 'id' | 'title' | 'description' | 'category'> & {
  created_at: Survey['createdAt'];
  end_date: Survey['endDate'];
};

export type QuestionRow = Pick<Question, 'id' | 'options' | 'position'> & {
  survey_id: Question['surveyId'];
  question_text: Question['questionText'];
  allow_multiple: Question['allowMultiple'];
  submission_count: Question['submissionCount'];
};

export type Database = {
  public: {
    Tables: {
      surveys: {
        Row: SurveyRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      questions: {
        Row: QuestionRow;
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'questions_survey_id_fkey';
            columns: ['survey_id'];
            isOneToOne: false;
            referencedRelation: 'surveys';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      submit_survey: {
        Args: { p_submission: SurveySubmission };
        Returns: Survey['id'];
      };
      create_survey: {
        Args: { p_survey: CreateSurveyInput };
        Returns: Survey['id'];
      };
    };
  };
};
