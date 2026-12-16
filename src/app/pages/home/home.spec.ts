import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { getEndingSoonSurveys, Home } from './home';
import { createSampleSurveys } from './sample-surveys';

describe('Home surveys', () => {
  afterEach(() => vi.useRealTimers());

  function renderHome() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Home);
    const host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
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

    return { fixture, host, active, past, list, selectCategory };
  }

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

  it('lists only active surveys, including those without a deadline', () => {
    const { list } = renderHome();
    const samples = createSampleSurveys();
    expect(list.querySelectorAll('app-survey-card')).toHaveLength(10);
    for (const survey of samples) {
      const active = survey.endDate === null || Date.parse(survey.endDate) > Date.now();
      expect(list.textContent.includes(survey.title)).toBe(active);
    }
  });

  it('switches the list without changing the highlights or deselecting both filters', () => {
    const { fixture, host, active, past, list } = renderHome();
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

  it('remembers the category for each status and only resets the current one', () => {
    const { fixture, host, active, past, list, selectCategory } = renderHome();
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
  });

  it('shows a category-specific empty state and restores the list on reset', () => {
    const { fixture, past, list, selectCategory } = renderHome();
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

  it('adds a survey to the open past list when its deadline is reached', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { fixture, past, list } = renderHome();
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
  });

  it('refreshes the highlights and removes expired surveys from the list', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const { fixture, host } = renderHome();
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
