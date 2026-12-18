import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { routes } from '../../app.routes';
import { SurveyService } from '../../services/survey-service';
import { createSampleSurveys } from '../../testing/sample-surveys';

describe('Survey detail route', () => {
  it('renders the survey metadata, numbered questions and disabled answer controls', async () => {
    const [survey] = createSampleSurveys();
    const first = survey.questions[0];
    const getSurveyById = vi
      .fn<SurveyService['getSurveyById']>()
      .mockResolvedValueOnce({
        ...survey,
        description: 'Choose your favourite activities.',
        endDate: '2030-07-04T12:00:00Z',
        questions: [
          first,
          { ...first, id: 'activities', questionText: 'Which activities?', allowMultiple: true },
        ],
      })
      .mockResolvedValueOnce({ ...survey, description: null, endDate: null });
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), { provide: SurveyService, useValue: { getSurveyById } }],
    });
    const router = await RouterTestingHarness.create('/survey/first');
    await router.fixture.whenStable();
    const page = router.routeNativeElement!;
    expect(page.querySelector('time')?.textContent).toBe('Ends on 04.07.2030');
    expect(page.textContent).toContain('Category: ' + survey.category);
    expect(page.textContent).toContain('Choose your favourite activities.');
    expect(page.querySelectorAll('h2')[1].textContent).toContain('Which activities?');
    expect(page.querySelectorAll('.hint')).toHaveLength(1);
    expect(page.querySelectorAll('input[type=radio]:disabled')).toHaveLength(2);
    expect(page.querySelectorAll('input[type=checkbox]:disabled')).toHaveLength(2);
    expect(page.querySelector('article button:disabled')).not.toBeNull();
    await router.navigateByUrl('/survey/second');
    await router.fixture.whenStable();
    expect(page.textContent).toContain('No end date');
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
      providers: [provideRouter(routes), { provide: SurveyService, useValue: { getSurveyById } }],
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
