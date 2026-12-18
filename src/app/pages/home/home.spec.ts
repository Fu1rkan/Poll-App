import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { CreateSurveyDialog } from '../../components/create-survey-dialog/create-survey-dialog';
import { surveyCategories } from '../../models/survey-category';
import { SurveyService } from '../../services/survey-service';
import { createSampleSurveys } from '../../testing/sample-surveys';
import { getEndingSoonSurveys, Home } from './home';

describe('Home surveys', () => {
  afterEach(() => vi.useRealTimers());

  function createHome(
    getSurveys = vi.fn<SurveyService['getSurveys']>().mockResolvedValue(createSampleSurveys()),
  ) {
    const createSurvey = vi.fn<SurveyService['createSurvey']>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SurveyService, useValue: { getSurveys, createSurvey } },
      ],
    });
    const fixture = TestBed.createComponent(Home);
    const host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    return { fixture, host, getSurveys, createSurvey };
  }

  async function renderHome() {
    const { fixture, host, getSurveys } = createHome();
    await fixture.whenStable();
    const [active, past] = host.querySelectorAll<HTMLButtonElement>(
      'app-survey-filter .filter-button',
    );
    const list = host.querySelector('app-survey-list')!;

    function selectCategory(name: string) {
      host.querySelector<HTMLButtonElement>('app-dropdown button')!.click();
      fixture.detectChanges();
      const options = host.querySelectorAll<HTMLButtonElement>('[role="option"]');
      Array.from(options)
        .find((option) => option.textContent.trim() === name)!
        .click();
      fixture.detectChanges();
    }

    return { fixture, host, active, past, list, selectCategory, getSurveys };
  }

  function mockShowModal() {
    const showModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = vi.fn();
    return () => {
      HTMLDialogElement.prototype.showModal = showModal;
    };
  }

  it('refreshes surveys once per new ID without reloading the page', async ({ onTestFinished }) => {
    onTestFinished(mockShowModal());
    const [survey] = createSampleSurveys();
    const getSurveys = vi
      .fn<SurveyService['getSurveys']>()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([survey]);
    const { fixture, host } = createHome(getSurveys);
    await fixture.whenStable();
    expect(host.querySelector('app-survey-list')).toBeNull();
    host.querySelector<HTMLButtonElement>('app-hero button')!.click();
    await fixture.whenStable();
    const dialog = fixture.debugElement.query(By.css('app-create-survey-dialog'));
    dialog.triggerEventHandler('surveyCreated', survey.id);
    await fixture.whenStable();

    expect(getSurveys).toHaveBeenCalledTimes(2);
    expect(host.querySelector('app-survey-list')?.textContent).toContain(survey.title);
    expect(host.querySelector('app-highlight-card')?.textContent).toContain(survey.title);
  });

  it('shows confirmation only after a successful publish and the draft dialog closing', async ({
    onTestFinished,
  }) => {
    onTestFinished(mockShowModal());
    const { fixture, host, createSurvey, getSurveys } = createHome();
    createSurvey.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce('new-id');
    await fixture.whenStable();
    const trigger = host.querySelector<HTMLButtonElement>('app-hero button')!;
    trigger.click();
    await fixture.whenStable();
    const draft = fixture.debugElement.query(By.directive(CreateSurveyDialog));
    draft.injector.get(CreateSurveyDialog).form.setValue({
      title: 'Team lunch',
      category: surveyCategories.team,
      description: null,
      endDate: null,
      questions: [{ questionText: 'When?', options: ['Monday', 'Tuesday'], allowMultiple: false }],
    });
    fixture.detectChanges();
    const dialog = host.querySelector('dialog')!;
    dialog.close = vi.fn();
    const publish = dialog.querySelector<HTMLButtonElement>('.primary-button')!;
    const confirmation = () => host.querySelector('app-confirmation-overlay dialog');

    publish.click();
    await fixture.whenStable();
    expect(dialog.querySelector('[role="alert"]')).not.toBeNull();
    expect(dialog.close).not.toHaveBeenCalled();
    expect(confirmation()).toBeNull();

    publish.click();
    await fixture.whenStable();
    expect(dialog.close).toHaveBeenCalledTimes(1);
    expect(confirmation()).toBeNull();
    dialog.dispatchEvent(new Event('close'));
    await fixture.whenStable();
    expect(host.querySelector('app-create-survey-dialog')).toBeNull();
    expect(confirmation()?.querySelector('h2')?.textContent).toBe('Your survey is now published!');

    confirmation()!.dispatchEvent(new Event('close'));
    await fixture.whenStable();
    expect(confirmation()).toBeNull();
    trigger.click();
    await fixture.whenStable();
    host.querySelector('dialog')!.dispatchEvent(new Event('close'));
    await fixture.whenStable();
    expect(confirmation()).toBeNull();
    expect(getSurveys).toHaveBeenCalledTimes(2);
  });

  it('opens a fresh draft from the hero after closing with Cancel', async ({ onTestFinished }) => {
    onTestFinished(mockShowModal());
    const { fixture, host, getSurveys } = await renderHome();
    const trigger = host.querySelector<HTMLButtonElement>('app-hero button')!;

    trigger.click();
    await fixture.whenStable();
    const dialog = host.querySelector('dialog')!;
    expect(dialog.showModal).toHaveBeenCalledTimes(1);
    expect(dialog.querySelector('h2')?.textContent).toBe('Create new survey');
    expect(dialog.querySelector<HTMLButtonElement>('.primary-button')?.disabled).toBe(true);

    const title = dialog.querySelector('input')!;
    title.value = 'Weekend plans';
    title.dispatchEvent(new Event('input'));
    dialog.querySelector<HTMLButtonElement>('.questions .secondary-button')!.click();
    await fixture.whenStable();
    expect(dialog.querySelectorAll('app-question-form')).toHaveLength(2);
    const firstQuestion = dialog.querySelector<HTMLInputElement>('#question-1')!;
    firstQuestion.value = 'Where should we go?';
    firstQuestion.dispatchEvent(new Event('input'));
    dialog.close = vi.fn(() => {
      dialog.dispatchEvent(new Event('close'));
    });
    dialog.querySelector<HTMLButtonElement>('[aria-label="Cancel"]')!.click();
    await fixture.whenStable();
    expect(dialog.close).toHaveBeenCalledTimes(1);
    expect(host.querySelector('dialog')).toBeNull();

    trigger.click();
    await fixture.whenStable();
    expect(host.querySelector<HTMLInputElement>('dialog input')?.value).toBe('');
    expect(host.querySelectorAll('app-question-form')).toHaveLength(1);
    expect(host.querySelector<HTMLInputElement>('#question-1')?.value).toBe('');
    expect(getSurveys).toHaveBeenCalledTimes(1);
  });

  it('shows loading and then an empty state without an error', async () => {
    const getSurveys = vi.fn<SurveyService['getSurveys']>().mockResolvedValue([]);
    const { fixture, host } = createHome(getSurveys);
    expect(host.querySelector('[role="status"]')?.textContent).toContain('Loading surveys');
    expect(host.querySelector('app-survey-list')).toBeNull();

    await fixture.whenStable();
    expect(host.querySelector('[role="status"]')?.textContent).toBe('No surveys available yet.');
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelector('app-highlight-card')).toBeNull();
    expect(getSurveys).toHaveBeenCalledTimes(1);
  });

  it('retries a failed request and displays the returned surveys', async () => {
    const getSurveys = vi
      .fn<SurveyService['getSurveys']>()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(createSampleSurveys());
    const { fixture, host } = createHome(getSurveys);
    await fixture.whenStable();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe("We couldn't load the surveys.");
    expect(host.querySelector('app-survey-card')).toBeNull();

    host.querySelector<HTMLButtonElement>('.survey-state button')!.click();
    await fixture.whenStable();
    expect(host.querySelector('.survey-state')).toBeNull();
    expect(host.querySelectorAll('app-survey-card')).toHaveLength(10);
    expect(getSurveys).toHaveBeenCalledTimes(2);
  });

  it('only includes surveys with an end date strictly in the future', () => {
    const now = Date.now();
    const [sample] = createSampleSurveys();
    const surveys = [
      { ...sample, endDate: null },
      { ...sample, endDate: new Date(now - 1).toISOString() },
      { ...sample, endDate: new Date(now).toISOString() },
      { ...sample, endDate: new Date(now + 1).toISOString() },
    ];

    expect(getEndingSoonSurveys(surveys, now)).toEqual([surveys[3]]);
  });

  it('selects the earliest three deadlines without changing the source order', () => {
    const [gaming, team, wellness] = createSampleSurveys();
    const last = { ...team, id: 'later', endDate: '2099-01-01T00:00:00Z' };
    const surveys = [last, wellness, gaming, team];

    expect(getEndingSoonSurveys(surveys, Date.now())).toEqual([team, wellness, gaming]);
    expect(surveys).toEqual([last, wellness, gaming, team]);
  });

  it('lists only active surveys, including those without a deadline', async () => {
    const { list } = await renderHome();
    const samples = createSampleSurveys();
    expect(list.querySelectorAll('app-survey-card')).toHaveLength(10);
    for (const survey of samples) {
      const active = survey.endDate === null || Date.parse(survey.endDate) > Date.now();
      expect(list.textContent.includes(survey.title)).toBe(active);
    }
  });

  it('switches the list without changing the highlights or deselecting both filters', async () => {
    const { fixture, host, active, past, list } = await renderHome();
    const highlights = host.querySelector('.highlights')!.textContent;
    const pressed = () => [active, past].map((button) => button.getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['true', 'false']);
    expect(list.textContent).toContain('No end date');

    past.click();
    fixture.detectChanges();
    expect(pressed()).toEqual(['false', 'true']);
    expect(list.querySelectorAll('app-survey-card')).toHaveLength(2);
    expect(list.textContent).toContain('Ended');
    expect(list.textContent).not.toContain('No end date');
    expect(host.querySelector('.highlights')!.textContent).toBe(highlights);

    past.click();
    fixture.detectChanges();
    expect(pressed()).toEqual(['false', 'true']);
    active.click();
    fixture.detectChanges();
    expect(pressed()).toEqual(['true', 'false']);
    expect(list.textContent).toContain('No end date');
    expect(list.textContent).not.toContain('Ended');
  });

  it('remembers the category for each status and only resets the current one', async () => {
    const { fixture, host, active, past, list, selectCategory, getSurveys } = await renderHome();
    const highlights = host.querySelector('.highlights')!.textContent;
    const categories = () =>
      Array.from(list.querySelectorAll('.category'), (category) => category.textContent.trim());

    selectCategory('Team Activities');
    expect(categories()).toEqual(['Team Activities', 'Team Activities']);
    expect(list.textContent).not.toContain('Ended');

    past.click();
    fixture.detectChanges();
    expect(categories()).toHaveLength(2);
    selectCategory('Gaming & Entertainment');
    expect(categories()).toEqual(['Gaming & Entertainment']);
    expect(list.textContent).toContain('Ended');

    active.click();
    fixture.detectChanges();
    expect(categories()).toEqual(['Team Activities', 'Team Activities']);
    past.click();
    fixture.detectChanges();
    expect(categories()).toEqual(['Gaming & Entertainment']);
    selectCategory('All Surveys');
    expect(past.getAttribute('aria-pressed')).toBe('true');
    expect(categories()).toHaveLength(2);
    expect(host.querySelector('app-dropdown .selected-value')).toBeNull();

    active.click();
    fixture.detectChanges();
    expect(categories()).toEqual(['Team Activities', 'Team Activities']);
    expect(host.querySelector('.highlights')!.textContent).toBe(highlights);
    expect(getSurveys).toHaveBeenCalledTimes(1);
  });

  it('shows a category-specific empty state and restores the list on reset', async () => {
    const { fixture, past, list, selectCategory } = await renderHome();
    past.click();
    fixture.detectChanges();
    selectCategory('Health & Wellness');
    expect(list.querySelector('[role="status"]')?.textContent.trim()).toBe(
      'No past surveys in Health & Wellness.',
    );
    expect(list.querySelector('app-survey-card')).toBeNull();

    selectCategory('All Surveys');
    expect(list.querySelector('[role="status"]')).toBeNull();
    expect(list.querySelectorAll('app-survey-card')).toHaveLength(2);
  });

  it('adds a survey to the open past list when its deadline is reached', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { fixture, past, list, getSurveys } = await renderHome();
    past.click();
    fixture.detectChanges();
    vi.advanceTimersByTime(86_400_000 - 1);
    fixture.detectChanges();
    expect(list.textContent).not.toContain('Next Team Event');

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(list.textContent).toContain('Next Team Event');
    expect(list.querySelectorAll('app-survey-card')).toHaveLength(3);
    expect(past.getAttribute('aria-pressed')).toBe('true');
    expect(getSurveys).toHaveBeenCalledTimes(1);
  });

  it('refreshes the highlights and removes expired surveys from the list', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { fixture, host } = await renderHome();
    const labels = () =>
      Array.from(host.querySelectorAll('app-highlight-card time'), (time) =>
        time.textContent.trim(),
      );

    expect(labels()).toEqual(['Ends in 1 Day', 'Ends in 2 Days', 'Ends in 3 Days']);

    vi.advanceTimersByTime(86_400_000);
    fixture.detectChanges();
    expect(labels()).toEqual(['Ends in 1 Day', 'Ends in 2 Days', 'Ends in 3 Days']);
    expect(host.querySelector('.highlights')?.textContent).toContain('Choose our next workshop');
    expect(host.textContent).not.toContain('Next Team Event');
    expect(host.querySelectorAll('app-survey-card')).toHaveLength(9);
  });
});
