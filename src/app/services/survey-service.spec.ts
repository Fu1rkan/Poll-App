import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SUPABASE_CONFIG } from './supabase-service';
import { SurveyService } from './survey-service';

describe('SurveyService', () => {
  const survey = {
    id: 'team',
    title: 'Plan our team day',
    description: null,
    category: 'Team Activities',
    created_at: '2026-01-10T12:00:00Z',
    end_date: null,
  };
  const question = {
    id: 'activities',
    survey_id: survey.id,
    question_text: 'Which activities would you join?',
    position: 1,
    allow_multiple: true,
    submission_count: 7,
    options: [
      { id: 'walk', text: 'Walking tour', votes: 5 },
      { id: 'quiz', text: 'Team quiz', votes: 4 },
    ],
  };

  function load(response: Response) {
    const request = vi.fn<typeof fetch>().mockResolvedValue(response);
    vi.stubGlobal('fetch', request);
    TestBed.overrideProvider(SUPABASE_CONFIG, {
      useValue: {
        supabaseUrl: 'https://example.supabase.co',
        supabasePublishableKey: 'sb_publishable_test',
      },
    });
    const result = TestBed.inject(SurveyService).getSurveys(new AbortController().signal);
    return { request, result };
  }

  afterEach(() => vi.unstubAllGlobals());

  it('reads both tables in one request and maps the questions in position order', async () => {
    const first = { ...question, id: 'day', question_text: 'Which day works?', position: 0 };
    const { request, result } = load(Response.json([{ ...survey, questions: [question, first] }]));
    const [mapped] = await result;

    expect(request).toHaveBeenCalledTimes(1);
    const [url, options] = request.mock.calls[0];
    expect(options?.method).toBe('GET');
    expect(new URL(String(url)).pathname).toBe('/rest/v1/surveys');
    expect(new URL(String(url)).searchParams.get('select')).toContain('questions(');
    expect(mapped).toEqual({
      id: survey.id,
      title: survey.title,
      description: null,
      category: survey.category,
      createdAt: survey.created_at,
      endDate: null,
      questions: [
        expect.objectContaining({ id: first.id, questionText: first.question_text, position: 0 }),
        {
          id: question.id,
          surveyId: survey.id,
          questionText: question.question_text,
          options: question.options,
          allowMultiple: true,
          position: 1,
          submissionCount: 7,
        },
      ],
    });
  });

  it('accepts an empty database', async () => {
    await expect(load(Response.json([])).result).resolves.toEqual([]);
  });

  it('rejects surveys without questions instead of returning an invalid model', async () => {
    const { result } = load(Response.json([{ ...survey, questions: [] }]));
    await expect(result).rejects.toThrow('at least one question');
  });

  it('propagates read failures so the user can retry', async () => {
    const { result } = load(Response.json({ message: 'Access denied' }, { status: 403 }));
    await expect(result).rejects.toThrow('Access denied');
  });
});
