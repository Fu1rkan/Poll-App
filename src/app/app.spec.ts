import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { App } from './app';
import { appConfig } from './app.config';
import { SurveyService } from './services/survey-service';

describe('App', () => {
  it('renders the orange logo with a link to the home page at the root URL', async () => {
    TestBed.configureTestingModule(appConfig);
    TestBed.overrideProvider(SurveyService, { useValue: { getSurveys: async () => [] } });
    const fixture = TestBed.createComponent(App);

    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const link = element.querySelector('app-home header a');
    expect(link?.getAttribute('href')).toBe('/');
    expect(link?.querySelector('img')?.getAttribute('src')).toBe('assets/logos/logo-orange.svg');
  });
});
