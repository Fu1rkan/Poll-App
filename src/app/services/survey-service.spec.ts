import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { CreateSurveyInput } from '../models/create-survey-input';
import type { SurveySubmission } from '../models/survey-submission';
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

  const input: CreateSurveyInput = {
    title: survey.title,
    category: survey.category,
    questions: [
      {
        questionText: question.question_text,
        options: ['Walking tour', 'Team quiz'],
        allowMultiple: true,
      },
    ],
  };

  function mockRequest(response: Response) {
    const request = vi.fn<typeof fetch>().mockResolvedValue(response);
    vi.stubGlobal('fetch', request);
    TestBed.overrideProvider(SUPABASE_CONFIG, {
      useValue: {
        supabaseUrl: 'https://example.supabase.co',
        supabasePublishableKey: 'sb_publishable_test',
      },
    });
    return { request, service: TestBed.inject(SurveyService) };
  }

  function load(response: Response) {
    const { request, service } = mockRequest(response);
    const result = service.getSurveys(new AbortController().signal);
    return { request, result };
  }

  afterEach(() => vi.unstubAllGlobals());

  it('posts the selected IDs once and requires confirmation for the same survey', async () => {
    const submission: SurveySubmission = {
      surveyId: survey.id,
      answers: [{ questionId: question.id, selectedOptionIds: ['walk', 'quiz'] }],
    };
    const { request, service } = mockRequest(Response.json(survey.id));
    await expect(service.submitSurvey(submission)).resolves.toBe(survey.id);
    const [url, options] = request.mock.calls[0];
    expect(new URL(String(url)).pathname).toBe('/rest/v1/rpc/submit_survey');
    expect(options?.method).toBe('POST');
    expect(options?.body).toBe(JSON.stringify({ p_submission: submission }));
    request.mockResolvedValueOnce(Response.json('other'));
    await expect(service.submitSurvey(submission)).rejects.toThrow('could not be confirmed');
    request.mockRejectedValueOnce(new TypeError('Offline'));
    await expect(service.submitSurvey(submission)).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('loads one survey and maps its options and question order in one request', async () => {
    const id = 'a4d5adbf-5a9c-438c-be49-a060089ae92e';
    const second = { ...question, survey_id: id };
    const first = { ...second, id: 'day', position: 0 };
    const { service, request } = mockRequest(
      Response.json([{ ...survey, id, questions: [second, first] }]),
    );
    const result = await service.getSurveyById(id, new AbortController().signal);
    expect(request).toHaveBeenCalledTimes(1);
    const url = new URL(String(request.mock.calls[0][0]));
    expect(url.searchParams.get('id')).toBe('eq.' + id);
    expect(url.searchParams.get('select')).toContain('questions(');
    expect(result?.questions.map((q) => q.position)).toEqual([0, 1]);
    expect(result?.questions[0].options).toEqual(first.options);
  });

  it('skips invalid IDs and distinguishes missing surveys from connection errors', async () => {
    const { service, request } = mockRequest(Response.json([]));
    const signal = new AbortController().signal;
    for (const id of ['', 'bad', 'a4d5adbf-5a9c-438c-be49-a060089ae92x']) {
      await expect(service.getSurveyById(id, signal)).resolves.toBeNull();
    }
    expect(request).not.toHaveBeenCalled();
    const id = 'a4d5adbf-5a9c-438c-be49-a060089ae92e';
    await expect(service.getSurveyById(id, signal)).resolves.toBeNull();
    request.mockResolvedValueOnce(Response.json({ message: 'Denied' }, { status: 403 }));
    await expect(service.getSurveyById(id, signal)).rejects.toThrow('Denied');
  });

  it('sends the draft to create_survey and returns the new ID', async () => {
    const id = 'a4d5adbf-5a9c-438c-be49-a060089ae92e';
    const { request, service } = mockRequest(Response.json(id));
    await expect(service.createSurvey(input)).resolves.toBe(id);
    expect(request).toHaveBeenCalledTimes(1);
    const [url, options] = request.mock.calls[0];
    expect(new URL(String(url)).pathname).toBe('/rest/v1/rpc/create_survey');
    expect(options?.method).toBe('POST');
    expect(options?.body).toBe(JSON.stringify({ p_survey: input }));
  });

  it('propagates a failed RPC without retrying', async () => {
    const { request, service } = mockRequest(
      Response.json({ message: 'Unavailable' }, { status: 503 }),
    );
    await expect(service.createSurvey(input)).rejects.toThrow('Unavailable');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('rejects a response without a survey ID', async () => {
    const { service } = mockRequest(Response.json(null));
    await expect(service.createSurvey(input)).rejects.toThrow('ID is missing');
  });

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
