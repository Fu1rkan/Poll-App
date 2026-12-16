import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { getEndingSoonSurveys, Home } from './home';
import { createSampleSurveys } from './sample-surveys';

describe('Home surveys', () => {
  afterEach(() => vi.useRealTimers());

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
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Home);
    const host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    const list = host.querySelector('app-survey-list')!;
    const samples = createSampleSurveys();
    expect(list.querySelectorAll('app-survey-card')).toHaveLength(10);
    for (const survey of samples) {
      const active = survey.endDate === null || Date.parse(survey.endDate) > Date.now();
      expect(list.textContent.includes(survey.title)).toBe(active);
    }
  });

  it('refreshes the highlights and removes expired surveys from the list', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Home);
    const host = fixture.nativeElement as HTMLElement;
    const labels = () =>
      Array.from(host.querySelectorAll('app-highlight-card time'), (time) =>
        time.textContent.trim(),
      );

    fixture.detectChanges();
    expect(labels()).toEqual(['Ends in 1 Day', 'Ends in 2 Days', 'Ends in 3 Days']);

    vi.advanceTimersByTime(86_400_000);
    fixture.detectChanges();
    expect(labels()).toEqual(['Ends in 1 Day', 'Ends in 2 Days', 'Ends in 3 Days']);
    expect(host.querySelector('.highlights')?.textContent).toContain('Choose our next workshop');
    expect(host.textContent).not.toContain('Next Team Event');
    expect(host.querySelectorAll('app-survey-card')).toHaveLength(9);
  });
});
