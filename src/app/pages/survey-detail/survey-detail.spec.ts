import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { routes } from '../../app.routes';
import { SurveyService } from '../../services/survey-service';
import { createSampleSurveys } from '../../testing/sample-surveys';
import { SurveyDetail } from './survey-detail';

describe('Survey detail route', () => {
  const stop = vi.fn();
  const watchResults = vi.fn<SurveyService['watchResults']>().mockReturnValue(stop);

  beforeEach(() => {
    watchResults.mockClear();
    stop.mockClear();
  });

  async function openSurvey(endDate: string | null = null) {
    const [sample] = createSampleSurveys();
    const first = sample.questions[0];
    const multiple = { ...first, id: 'multiple', allowMultiple: true };
    const getSurveyById = vi
      .fn<SurveyService['getSurveyById']>()
      .mockImplementation(async (id) => ({
        ...sample,
        id,
        endDate,
        questions: [first, multiple],
      }));
    const submitSurvey = vi.fn<SurveyService['submitSurvey']>().mockResolvedValue('first');
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: SurveyService, useValue: { getSurveyById, submitSurvey, watchResults } },
      ],
    });
    const router = await RouterTestingHarness.create();
    const component = await router.navigateByUrl('/survey/first', SurveyDetail);
    await router.fixture.whenStable();
    const page = router.routeNativeElement!;
    const inputs = page.querySelectorAll<HTMLInputElement>('article input');
    const complete = page.querySelector<HTMLButtonElement>('.complete')!;
    function choose(index: number) {
      inputs[index].click();
      router.detectChanges();
    }
    return { router, component, page, complete, choose, first, submitSurvey, getSurveyById };
  }

  it('updates results without losing selections or listening twice and cleans up on navigation', async () => {
    const { router, component, page, choose, first, getSurveyById } = await openSurvey();
    choose(0);
    choose(3);
    const vote = component.submission();
    const [id, receive] = watchResults.mock.calls[0];
    expect(id).toBe('first');
    const updated = {
      ...first,
      submissionCount: 100,
      options: [
        { ...first.options[0], votes: 73 },
        { ...first.options[1], votes: 27 },
      ] as const,
    };
    receive(new Map([[first.id, updated]]));
    router.detectChanges();
    expect(page.querySelector('app-survey-results')?.textContent).toContain('73%');
    expect(component.submission()).toEqual(vote);
    expect(page.querySelectorAll('article input:checked')).toHaveLength(2);
    expect(getSurveyById).toHaveBeenCalledTimes(1);
    expect(watchResults).toHaveBeenCalledTimes(1);
    await router.navigateByUrl('/survey/second');
    await router.fixture.whenStable();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(watchResults.mock.calls.map(([id]) => id)).toEqual(['first', 'second']);
    router.fixture.destroy();
    expect(stop).toHaveBeenCalledTimes(2);
  });

  function retryLiveResults(router: RouterTestingHarness, page: HTMLElement) {
    watchResults.mock.calls[0][2](false);
    router.detectChanges();
    const results = page.querySelector('app-survey-results')!;
    expect(results.textContent).toContain('Live updates are unavailable');
    expect(results.textContent).not.toContain('LIVE');
    results.querySelector<HTMLButtonElement>('.primary-button')!.click();
    router.detectChanges();
    expect(results.textContent).toContain('Connecting to live updates');
    return results;
  }

  it('keeps answers while retrying unavailable live results', async () => {
    const { router, component, page, choose, submitSurvey } = await openSurvey();
    choose(0);
    choose(2);
    const vote = component.submission();
    const results = retryLiveResults(router, page);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(watchResults.mock.calls.map(([id]) => id)).toEqual(['first', 'first']);
    watchResults.mock.calls[1][2](true);
    router.detectChanges();
    expect(results.textContent).toContain('LIVE');
    expect(component.submission()).toEqual(vote);
    expect(submitSurvey).not.toHaveBeenCalled();
  });

  it('locks while submitting, reloads on confirmation and allows another independent vote', async () => {
    const { router, page, complete, choose, submitSurvey, getSurveyById, component } =
      await openSurvey();
    let confirm!: (id: string) => void;
    const pending = new Promise<string>((resolve) => (confirm = resolve));
    submitSurvey.mockReturnValueOnce(pending);
    choose(0);
    choose(2);
    choose(3);
    const vote = component.submission();
    complete.click();
    complete.click();
    router.detectChanges();
    expect(submitSurvey).toHaveBeenCalledExactlyOnceWith(vote);
    expect(complete.textContent).toContain('Submitting...');
    expect(page.querySelectorAll('article input:disabled')).toHaveLength(4);
    expect(page.textContent).not.toContain('Your vote has been submitted.');
    confirm('first');
    await pending;
    await router.fixture.whenStable();
    expect(page.textContent).toContain('Your vote has been submitted.');
    expect(getSurveyById).toHaveBeenCalledTimes(2);
    expect(page.querySelectorAll('article input:checked')).toHaveLength(0);
    expect(complete.disabled).toBe(true);
    choose(1);
    choose(3);
    complete.click();
    await router.fixture.whenStable();
    expect(submitSurvey).toHaveBeenCalledTimes(2);
    expect(getSurveyById).toHaveBeenCalledTimes(3);
    expect(watchResults).toHaveBeenCalledTimes(1);
  });

  it('preserves choices on uncertain delivery and locks if the server reports expiry', async () => {
    const { router, page, complete, choose, submitSurvey } = await openSurvey();
    submitSurvey
      .mockRejectedValueOnce(new TypeError('Offline'))
      .mockRejectedValueOnce({ code: 'PS001', message: 'Voting closed.' });
    choose(0);
    choose(2);
    complete.click();
    await router.fixture.whenStable();
    expect(page.textContent).toContain('may have been saved');
    expect(page.querySelectorAll('article input:checked')).toHaveLength(2);
    expect(submitSurvey).toHaveBeenCalledTimes(1);
    complete.click();
    await router.fixture.whenStable();
    expect(page.textContent).toContain('This survey has ended.');
    expect(page.querySelectorAll('article input:disabled')).toHaveLength(4);
    expect(page.querySelector('.complete')).toBeNull();
  });

  it('retries only the read if refreshing a confirmed vote fails', async () => {
    const { router, page, complete, choose, submitSurvey, getSurveyById } = await openSurvey();
    getSurveyById.mockRejectedValueOnce(new Error('Offline'));
    choose(0);
    choose(2);
    complete.click();
    await router.fixture.whenStable();
    expect(page.textContent).toContain('Your vote has been submitted.');
    expect(page.textContent).toContain("couldn't refresh");
    page.querySelector<HTMLButtonElement>('main button')!.click();
    await router.fixture.whenStable();
    expect(getSurveyById).toHaveBeenCalledTimes(3);
    expect(submitSurvey).toHaveBeenCalledTimes(1);
    expect(page.querySelectorAll('article input:checked')).toHaveLength(0);
  });

  it('replaces radio choices, toggles checkboxes and prepares only complete submissions', async () => {
    const { component, complete, choose, first } = await openSurvey();
    const original = structuredClone(first);
    expect(complete.disabled).toBe(true);
    choose(0);
    expect(component.submission()).toBeNull();
    choose(2);
    expect(complete.disabled).toBe(false);
    choose(3);
    choose(1);
    expect(component.submission()).toEqual({
      surveyId: 'first',
      answers: [
        { questionId: first.id, selectedOptionIds: ['no'] },
        { questionId: 'multiple', selectedOptionIds: ['yes', 'no'] },
      ],
    });
    choose(2);
    expect(component.submission()?.answers[1].selectedOptionIds).toEqual(['no']);
    choose(3);
    expect(complete.disabled).toBe(true);
    expect(component.submission()).toBeNull();
    expect(first).toEqual(original);
  });

  it('clears answers even when the next survey uses the same question and option IDs', async () => {
    const { router, component, page, choose } = await openSurvey();
    choose(1);
    choose(2);
    expect(component.submission()).not.toBeNull();
    await router.navigateByUrl('/survey/second');
    await router.fixture.whenStable();
    expect(page.querySelectorAll('article input:checked')).toHaveLength(0);
    expect(component.submission()).toBeNull();
  });

  it('locks a completed survey at its deadline', async ({ onTestFinished }) => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const { router, component, page, complete, choose } = await openSurvey(
      new Date(Date.now() + 5000).toISOString(),
    );
    choose(0);
    choose(3);
    expect(complete.disabled).toBe(false);
    vi.advanceTimersByTime(5000);
    router.detectChanges();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(page.querySelectorAll('article input:disabled')).toHaveLength(4);
    expect(page.querySelector('.complete')).toBeNull();
    expect(page.querySelector('.badge')?.textContent).toBe('Ended');
    expect(page.querySelector('time')?.textContent).toContain('Ended on');
    expect(page.querySelector('app-survey-results')?.textContent).toContain('Survey results');
    expect(page.textContent).not.toContain('LIVE');
    expect(component.submission()).toBeNull();
  });

  it('renders the survey metadata, numbered questions and disabled answer controls', async () => {
    const [survey] = createSampleSurveys();
    const first = survey.questions[0];
    const getSurveyById = vi
      .fn<SurveyService['getSurveyById']>()
      .mockResolvedValueOnce({
        ...survey,
        description: 'Choose your favourite activities.',
        endDate: '2020-07-04T12:00:00Z',
        questions: [
          first,
          { ...first, id: 'activities', questionText: 'Which activities?', allowMultiple: true },
        ],
      })
      .mockResolvedValueOnce({ ...survey, description: null, endDate: null });
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: SurveyService, useValue: { getSurveyById, watchResults } },
      ],
    });
    const router = await RouterTestingHarness.create('/survey/first');
    await router.fixture.whenStable();
    const page = router.routeNativeElement!;
    expect(page.querySelector('time')?.textContent).toBe('Ended on 04.07.2020');
    expect(page.textContent).toContain('This survey ended without any responses.');
    expect(watchResults).not.toHaveBeenCalled();
    expect(page.textContent).toContain('Category: ' + survey.category);
    expect(page.textContent).toContain('Choose your favourite activities.');
    expect(page.querySelectorAll('h2')[1].textContent).toContain('Which activities?');
    expect(page.querySelectorAll('.hint')).toHaveLength(1);
    expect(page.querySelectorAll('input[type=radio]:disabled')).toHaveLength(2);
    expect(page.querySelectorAll('input[type=checkbox]:disabled')).toHaveLength(2);
    expect(page.querySelector('.complete')).toBeNull();
    await router.navigateByUrl('/survey/second');
    await router.fixture.whenStable();
    expect(page.textContent).toContain('No end date');
    expect(page.textContent).toContain('There are no answers yet.');
    expect(page.querySelector('.description')).toBeNull();
    expect(page.querySelectorAll('h2')).toHaveLength(1);
  });

  it('updates the title and handles missing surveys and errors on route changes', async () => {
    const [survey] = createSampleSurveys();
    const getSurveyById = vi
      .fn<SurveyService['getSurveyById']>()
      .mockResolvedValueOnce(survey)
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error('Offline'));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: SurveyService, useValue: { getSurveyById, watchResults } },
      ],
    });
    const router = await RouterTestingHarness.create();
    async function open(id: string) {
      await router.navigateByUrl('/survey/' + id);
      await router.fixture.whenStable();
      return router.routeNativeElement!;
    }

    const page = await open(survey.id);
    expect(page.querySelector('h1')?.textContent).toBe(survey.title);
    expect(page.querySelector('header img')?.getAttribute('src')).toBe(
      'assets/logos/logo-purple.svg',
    );
    expect(page.querySelector('header a')?.getAttribute('href')).toBe('/');
    expect((await open('missing')).textContent).toContain('Survey not found.');
    expect((await open('offline')).querySelector('[role="alert"]')?.textContent).toContain(
      "couldn't load",
    );
    expect(getSurveyById.mock.calls.map(([id]) => id)).toEqual([survey.id, 'missing', 'offline']);
  });
});
