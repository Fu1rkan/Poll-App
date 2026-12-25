import { TestBed } from '@angular/core/testing';
import { type Mock, onTestFinished, vi } from 'vitest';
import type { CreateSurveyInput } from '../models/create-survey-input';
import type { SurveySummary } from '../models/survey';
import { SURVEY_CATEGORIES } from '../models/survey-category';
import type { SurveySubmission } from '../models/survey-submission';
import { SUPABASE_CONFIG, SupabaseService } from './supabase-service';
import { SurveyService } from './survey-service';

describe('SurveyService', () => {
  const detailId = 'a4d5adbf-5a9c-438c-be49-a060089ae92e';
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
    category: SURVEY_CATEGORIES.team,
    questions: [
      {
        questionText: question.question_text,
        options: ['Walking tour', 'Team quiz'],
        allowMultiple: true,
      },
    ],
  };

  interface RealtimeMock {
    client: { channel: Mock; removeChannel: Mock; from: Mock };
    query: { select: Mock; eq: Mock; abortSignal: Mock };
  }

  interface TestWatch {
    receive: Mock;
    live: Mock;
    stop: ReturnType<SurveyService['watchResults']>;
    channel: { on: Mock; subscribe: Mock };
    status: (status: string) => void | Promise<void>;
    update: (payload: { new: typeof question }) => void;
  }

  type FetchMock = Mock<typeof fetch>;

  function mockRequest(response: Response): { request: FetchMock; service: SurveyService } {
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

  function load(response: Response): { request: FetchMock; result: Promise<SurveySummary[]> } {
    const { request, service } = mockRequest(response);
    const result = service.getSurveys(new AbortController().signal);
    return { request, result };
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function mockRealtime(): RealtimeMock {
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      abortSignal: vi.fn().mockResolvedValue({ data: [{ ...question, submission_count: 10 }] }),
    };
    const client = {
      channel: vi.fn(),
      removeChannel: vi.fn(),
      from: vi.fn().mockReturnValue(query),
    };
    TestBed.overrideProvider(SupabaseService, { useValue: { client } });
    return { client, query };
  }

  function startWatch(client: RealtimeMock['client']): TestWatch {
    const channel = { on: vi.fn().mockReturnThis(), subscribe: vi.fn() };
    client.channel.mockReturnValueOnce(channel);
    const receive = vi.fn();
    const live = vi.fn();
    const stop = TestBed.inject(SurveyService).watchResults(survey.id, receive, live);
    onTestFinished(() => stop());
    const status = channel.subscribe.mock.calls[0][0];
    const update = channel.on.mock.calls[0][2];
    return { receive, live, stop, channel, status, update };
  }

  function setupRealtime(): RealtimeMock & TestWatch {
    vi.useFakeTimers();
    const { client, query } = mockRealtime();
    return { client, query, ...startWatch(client) };
  }

  it('scopes realtime updates to the current survey', () => {
    const { client, channel, update, receive } = setupRealtime();
    expect(channel.on).toHaveBeenCalledWith(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'questions', filter: 'survey_id=eq.team' },
      expect.any(Function),
    );
    expect(client.from).not.toHaveBeenCalled();
    update({ new: { ...question, survey_id: 'other', id: 'foreign' } });
    vi.advanceTimersByTime(100);
    expect(receive).not.toHaveBeenCalled();
  });

  it('batches scoped updates without overwriting newer results during the first sync', async () => {
    const { query, status, update, receive } = setupRealtime();
    query.abortSignal.mockResolvedValueOnce({
      data: [question, { ...question, id: 'day', submission_count: 8 }],
    });
    const firstSync = status('SUBSCRIBED');
    update({ new: { ...question, submission_count: 9 } });
    await firstSync;
    vi.advanceTimersByTime(100);
    expect(receive).toHaveBeenCalledTimes(1);
    const results = receive.mock.calls[0][0];
    expect(results.get('day').submissionCount).toBe(8);
    expect(results.get(question.id).submissionCount).toBe(9);
  });

  it('resynchronizes realtime results after reconnecting', async () => {
    const { client, query, status, live, update, receive } = setupRealtime();
    await status('SUBSCRIBED');
    expect(client.from).toHaveBeenCalledExactlyOnceWith('questions');
    expect(query.eq).toHaveBeenCalledWith('survey_id', survey.id);
    await status('CHANNEL_ERROR');
    expect(live).toHaveBeenLastCalledWith(false);
    await status('SUBSCRIBED');
    expect(live).toHaveBeenLastCalledWith(true);
    expect(client.from).toHaveBeenCalledTimes(2);
    update({ new: question });
    vi.advanceTimersByTime(100);
    expect(receive.mock.calls[0][0].get(question.id).submissionCount).toBe(10);
  });

  it('reports failed realtime sync and stops pending work on leave', async () => {
    const { client, channel, query, status, update, receive, live, stop } = setupRealtime();
    await status('TIMED_OUT');
    query.abortSignal.mockResolvedValueOnce({ data: null, error: { message: 'Offline' } });
    await status('SUBSCRIBED');
    expect(live).toHaveBeenLastCalledWith(false);
    update({ new: question });
    stop();
    await status('SUBSCRIBED');
    vi.advanceTimersByTime(100);
    expect(receive).not.toHaveBeenCalled();
    expect(client.removeChannel).toHaveBeenCalledExactlyOnceWith(channel);
    expect(client.from).toHaveBeenCalledTimes(1);
  });

  it('delivers the final pending batch once before disconnecting at expiry', () => {
    const { client, update, receive, stop } = setupRealtime();
    update({ new: question });
    update({ new: { ...question, submission_count: 8 } });
    stop('expired');
    expect(receive).toHaveBeenCalledBefore(client.removeChannel);
    expect(receive.mock.calls[0][0].get(question.id).submissionCount).toBe(8);
    vi.advanceTimersByTime(100);
    expect(receive).toHaveBeenCalledTimes(1);
    expect(client.from).not.toHaveBeenCalled();
  });

  it('does not repeat a batch already delivered before expiry', () => {
    const { update, receive, stop } = setupRealtime();
    update({ new: question });
    vi.advanceTimersByTime(100);
    stop('expired');
    expect(receive).toHaveBeenCalledTimes(1);
  });

  it('isolates parallel realtime subscriptions for the same survey', async () => {
    const first = setupRealtime();
    const second = startWatch(first.client);
    first.update({ new: { ...question, submission_count: 12 } });
    const sync = second.status('SUBSCRIBED');
    first.stop();
    await sync;
    vi.advanceTimersByTime(100);
    expect(first.receive).not.toHaveBeenCalled();
    expect(second.live).toHaveBeenCalledWith(true);
    expect(second.receive.mock.calls[0][0].get(question.id).submissionCount).toBe(10);
  });

  it('times out a stalled publish request without retrying it', async () => {
    vi.useFakeTimers();
    const { request, service } = mockRequest(Response.json(null));
    request.mockImplementationOnce(
      (_, options) =>
        new Promise((_, reject) => {
          options?.signal?.addEventListener('abort', () => reject(new Error('Timed out')));
        }),
    );
    const result = expect(service.createSurvey(input)).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(30_000);
    await result;
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('classifies vote errors by SQLSTATE regardless of message text', () => {
    const message = 'This survey has ended.';
    expect(SurveyService.getVoteErrorState({ code: 'PS001' })).toBe('ended');
    expect(SurveyService.getVoteErrorState({ code: 'PS002' })).toBe('rejected');
    expect(SurveyService.getVoteErrorState({ code: '22023', message })).toBe('rejected');
    expect(SurveyService.getVoteErrorState({ code: 'XX000', message })).toBe('uncertain');
    expect(SurveyService.getVoteErrorState(new Error(message))).toBe('uncertain');
  });

  function expectRpc(call: Parameters<typeof fetch>, name: string, body: object): void {
    const [url, options] = call;
    expect(new URL(String(url)).pathname).toBe('/rest/v1/rpc/' + name);
    expect(options?.method).toBe('POST');
    expect(options?.body).toBe(JSON.stringify(body));
  }

  it('posts the selected IDs once and requires confirmation for the same survey', async () => {
    const submission: SurveySubmission = {
      surveyId: survey.id,
      answers: [{ questionId: question.id, selectedOptionIds: ['walk', 'quiz'] }],
    };
    const { request, service } = mockRequest(Response.json(survey.id));
    await expect(service.submitSurvey(submission)).resolves.toBe(survey.id);
    expectRpc(request.mock.calls[0], 'submit_survey', { p_submission: submission });
    request.mockResolvedValueOnce(Response.json('other'));
    await expect(service.submitSurvey(submission)).rejects.toThrow('could not be confirmed');
    request.mockRejectedValueOnce(new TypeError('Offline'));
    await expect(service.submitSurvey(submission)).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('loads one survey and maps its options and question order in one request', async () => {
    const second = { ...question, survey_id: detailId };
    const first = { ...second, id: 'day', position: 0 };
    const { service, request } = mockRequest(
      Response.json([{ ...survey, id: detailId, questions: [second, first] }]),
    );
    const result = await service.getSurveyById(detailId, new AbortController().signal);
    expect(request).toHaveBeenCalledTimes(1);
    const url = new URL(String(request.mock.calls[0][0]));
    expect(url.searchParams.get('id')).toBe('eq.' + detailId);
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
    await expect(service.getSurveyById(detailId, signal)).resolves.toBeNull();
    request.mockResolvedValueOnce(Response.json({ message: 'Denied' }, { status: 403 }));
    await expect(service.getSurveyById(detailId, signal)).rejects.toThrow('Denied');
  });

  it('sends the draft to create_survey and returns the new ID', async () => {
    const { request, service } = mockRequest(Response.json(detailId));
    await expect(service.createSurvey(input)).resolves.toBe(detailId);
    expect(request).toHaveBeenCalledTimes(1);
    expectRpc(request.mock.calls[0], 'create_survey', { p_survey: input });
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

  it('requests only the four survey summary fields for the home page', async () => {
    const { id, title, category } = survey;
    const endDate = '2027-01-15T12:00:00Z';
    const { request, result } = load(Response.json([{ id, title, category, end_date: endDate }]));
    expect(await result).toEqual([{ id, title, category, endDate }]);
    expect(request).toHaveBeenCalledTimes(1);

    const [url, options] = request.mock.calls[0];
    const query = new URL(String(url));
    expect(options?.method).toBe('GET');
    expect(query.pathname).toBe('/rest/v1/surveys');
    expect(query.searchParams.get('select')).toBe('id,title,category,end_date');
  });

  it('maps full survey and question fields for the detail page', async () => {
    const row = { ...survey, id: detailId, questions: [{ ...question, survey_id: detailId }] };
    const { service } = mockRequest(Response.json([row]));
    const result = await service.getSurveyById(detailId, new AbortController().signal);
    expect(result?.description).toBeNull();
    expect(result?.createdAt).toBe(survey.created_at);
    expect(result?.questions[0]).toMatchObject({
      surveyId: detailId,
      questionText: question.question_text,
      allowMultiple: true,
      submissionCount: 7,
    });
  });

  it('accepts an empty database', async () => {
    await expect(load(Response.json([])).result).resolves.toEqual([]);
  });

  it('rejects surveys without questions instead of returning an invalid model', async () => {
    const { service } = mockRequest(Response.json([{ ...survey, id: detailId, questions: [] }]));
    const result = service.getSurveyById(detailId, new AbortController().signal);
    await expect(result).rejects.toThrow('at least one question');
  });

  it('propagates read failures so the user can retry', async () => {
    const { result } = load(Response.json({ message: 'Access denied' }, { status: 403 }));
    await expect(result).rejects.toThrow('Access denied');
  });
});
