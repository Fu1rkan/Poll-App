import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { routes } from '../../app.routes';
import { SurveyService } from '../../services/survey-service';
import { createSampleSurveys } from '../../testing/sample-surveys';

describe('Survey detail route', () => {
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
