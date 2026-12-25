import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { type Mock, onTestFinished, vi } from 'vitest';
import { CreateSurveyDialog } from '../../components/create-survey-dialog/create-survey-dialog';
import { SURVEY_CATEGORIES } from '../../models/survey-category';
import { SurveyService } from '../../services/survey-service';
import { createSampleSurveys } from '../../testing/sample-surveys';
import { getEndingSoonSurveys, Home } from './home';

interface HomeFixture {
  fixture: ComponentFixture<Home>;
  host: HTMLElement;
  getSurveys: Mock<SurveyService['getSurveys']>;
  createSurvey: Mock<SurveyService['createSurvey']>;
}

interface FilterControls {
  active: HTMLButtonElement;
  past: HTMLButtonElement;
  click: (button: HTMLButtonElement) => void;
  selectCategory: (name: string) => void;
}

interface HomePage extends HomeFixture, FilterControls {
  list: Element;
  categories: () => string[];
  highlights: string;
}

interface DraftPage extends HomePage {
  trigger: HTMLButtonElement;
  dialog: HTMLDialogElement;
  confirmation: () => Element | null;
}

type PublishPage = DraftPage & { publish: HTMLButtonElement };

describe('Home surveys', () => {
  afterEach(() => vi.useRealTimers());

  function createHome(request?: HomeFixture['getSurveys']): HomeFixture {
    const getSurveys =
      request ?? vi.fn<SurveyService['getSurveys']>().mockResolvedValue(createSampleSurveys());
    const createSurvey = vi.fn<SurveyService['createSurvey']>();
    const service = { getSurveys, createSurvey };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: SurveyService, useValue: service }],
    });
    const fixture = TestBed.createComponent(Home);
    const host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    return { fixture, host, getSurveys, createSurvey };
  }

  function filterControls({ fixture, host }: HomeFixture): FilterControls {
    const [active, past] = host.querySelectorAll<HTMLButtonElement>('.filter-button');
    function click(button: HTMLButtonElement): void {
      button.click();
      fixture.detectChanges();
    }
    function selectCategory(name: string): void {
      click(host.querySelector<HTMLButtonElement>('app-dropdown button')!);
      const options = host.querySelectorAll<HTMLButtonElement>('[role="option"]');
      click(Array.from(options).find((option) => option.textContent.trim() === name)!);
    }
    return { active, past, click, selectCategory };
  }

  async function renderHome(): Promise<HomePage> {
    const home = createHome();
    await home.fixture.whenStable();
    const list = home.host.querySelector('app-survey-list')!;
    const categories = (): string[] =>
      Array.from(list.querySelectorAll('.category'), (category) => category.textContent.trim());
    const highlights = home.host.querySelector('.highlights')!.textContent;
    return { ...home, ...filterControls(home), list, categories, highlights };
  }

  it('routes highlights, active cards and past cards to their survey', async () => {
    const { click, host, list, past } = await renderHome();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    host.querySelector<HTMLButtonElement>('app-highlight-card button')!.click();
    list.querySelector<HTMLButtonElement>('app-survey-card button')!.click();
    click(past);
    list.querySelector<HTMLButtonElement>('app-survey-card button')!.click();
    expect(navigate.mock.calls).toEqual([
      [['/survey', 'team-event']],
      [['/survey', 'gaming']],
      [['/survey', 'movie-night']],
    ]);
  });

  function mockShowModal(): void {
    const prototype = HTMLDialogElement.prototype;
    const original = prototype.showModal;
    prototype.showModal = vi.fn();
    onTestFinished(() => {
      prototype.showModal = original;
    });
  }

  async function openDraft(): Promise<DraftPage> {
    mockShowModal();
    const home = await renderHome();
    const { host, fixture } = home;
    const trigger = host.querySelector<HTMLButtonElement>('app-hero button')!;
    trigger.click();
    await fixture.whenStable();
    const dialog = host.querySelector('dialog')!;
    dialog.close = vi.fn();
    const confirmation = (): Element | null =>
      host.querySelector('app-confirmation-overlay dialog');
    return { ...home, trigger, dialog, confirmation };
  }

  async function preparePublish(): Promise<PublishPage> {
    const draftPage = await openDraft();
    const { fixture, dialog, createSurvey } = draftPage;
    const draft = fixture.debugElement.query(By.directive(CreateSurveyDialog));
    draft.injector.get(CreateSurveyDialog).form.patchValue({
      title: 'Team lunch',
      category: SURVEY_CATEGORIES.team,
      questions: [{ questionText: 'When?', options: ['Monday', 'Tuesday'], allowMultiple: false }],
    });
    fixture.detectChanges();
    const publish = dialog.querySelector<HTMLButtonElement>('.primary-button')!;
    createSurvey.mockResolvedValue('new-id');
    return { ...draftPage, publish };
  }

  async function publishDraft(draft: PublishPage): Promise<void> {
    const { fixture, host, dialog, confirmation, publish } = draft;
    publish.click();
    await fixture.whenStable();
    expect(dialog.close).toHaveBeenCalledTimes(1);
    expect(confirmation()).toBeNull();
    dialog.dispatchEvent(new Event('close'));
    await fixture.whenStable();
    expect(host.querySelector('app-create-survey-dialog')).toBeNull();
    expect(confirmation()?.querySelector('h2')?.textContent).toBe('Your survey is now published!');
  }

  it('shows confirmation only after a successful retry and the draft dialog closing', async () => {
    const draft = await preparePublish();
    draft.createSurvey.mockRejectedValueOnce(new Error('Unavailable'));
    draft.publish.click();
    await draft.fixture.whenStable();
    expect(draft.dialog.querySelector('[role="alert"]')).not.toBeNull();
    expect(draft.dialog.close).not.toHaveBeenCalled();
    expect(draft.confirmation()).toBeNull();
    await publishDraft(draft);
  });

  it('navigates once on confirmation and forgets the published ID on a new draft', async () => {
    const draft = await preparePublish();
    const { fixture, host, confirmation, trigger, getSurveys } = draft;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await publishDraft(draft);
    expect(navigate).not.toHaveBeenCalled();
    confirmation()!.dispatchEvent(new Event('close'));
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/survey', 'new-id']);
    expect(confirmation()).toBeNull();
    trigger.click();
    await fixture.whenStable();
    host.querySelector('dialog')!.dispatchEvent(new Event('close'));
    await fixture.whenStable();
    expect(confirmation()).toBeNull();
    expect(getSurveys).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  function fillInput(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function editDraft(): Promise<DraftPage> {
    const draft = await openDraft();
    const { fixture, dialog } = draft;
    expect(dialog.showModal).toHaveBeenCalledTimes(1);
    expect(dialog.querySelector('h2')?.textContent).toBe('Create new survey');
    expect(dialog.querySelector<HTMLButtonElement>('.primary-button')?.disabled).toBe(true);

    fillInput(dialog.querySelector('input')!, 'Weekend plans');
    dialog.querySelector<HTMLButtonElement>('.questions .secondary-button')!.click();
    await fixture.whenStable();
    expect(dialog.querySelectorAll('app-question-form')).toHaveLength(2);
    fillInput(dialog.querySelector<HTMLInputElement>('#question-1')!, 'Where should we go?');
    return draft;
  }

  it('opens a fresh draft from the hero after closing with Cancel', async () => {
    const { fixture, host, getSurveys, trigger, dialog } = await editDraft();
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
    const { click, host, active, past, list, highlights } = await renderHome();
    const pressed = (): (string | null)[] =>
      [active, past].map((button) => button.getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['true', 'false']);
    expect(list.textContent).toContain('No end date');

    click(past);
    expect(pressed()).toEqual(['false', 'true']);
    expect(list.querySelectorAll('app-survey-card')).toHaveLength(2);
    expect(list.textContent).toContain('Ended');
    expect(list.textContent).not.toContain('No end date');
    expect(host.querySelector('.highlights')!.textContent).toBe(highlights);

    click(past);
    expect(pressed()).toEqual(['false', 'true']);
    click(active);
    expect(pressed()).toEqual(['true', 'false']);
    expect(list.textContent).toContain('No end date');
    expect(list.textContent).not.toContain('Ended');
  });

  async function selectDifferentCategories(): Promise<HomePage> {
    const home = await renderHome();
    const { click, past, list, selectCategory, categories } = home;

    selectCategory('Team Activities');
    expect(categories()).toEqual(['Team Activities', 'Team Activities']);
    expect(list.textContent).not.toContain('Ended');

    click(past);
    expect(categories()).toHaveLength(2);
    selectCategory('Gaming & Entertainment');
    expect(categories()).toEqual(['Gaming & Entertainment']);
    expect(list.textContent).toContain('Ended');
    return home;
  }

  it('remembers each category and resets only the current status', async () => {
    const { click, host, active, past, categories, selectCategory, highlights, getSurveys } =
      await selectDifferentCategories();
    click(active);
    expect(categories()).toEqual(['Team Activities', 'Team Activities']);
    click(past);
    expect(categories()).toEqual(['Gaming & Entertainment']);
    selectCategory('All Surveys');
    expect(past.getAttribute('aria-pressed')).toBe('true');
    expect(categories()).toHaveLength(2);
    expect(host.querySelector('app-dropdown .selected-value')).toBeNull();

    click(active);
    expect(categories()).toEqual(['Team Activities', 'Team Activities']);
    expect(host.querySelector('.highlights')!.textContent).toBe(highlights);
    expect(getSurveys).toHaveBeenCalledTimes(1);
  });

  it('shows a category-specific empty state and restores the list on reset', async () => {
    const { click, past, list, selectCategory } = await renderHome();
    click(past);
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
    const { click, fixture, past, list, getSurveys } = await renderHome();
    click(past);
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
    const labels = (): string[] =>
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
