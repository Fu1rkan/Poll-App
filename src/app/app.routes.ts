import { Routes } from '@angular/router';
import type { SurveyDetail } from './pages/survey-detail/survey-detail';

/** Loads the detail page on demand for all survey routes. */
const loadSurveyDetail = (): Promise<typeof SurveyDetail> =>
  import('./pages/survey-detail/survey-detail').then((m) => m.SurveyDetail);

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  { path: 'survey/:id', loadComponent: loadSurveyDetail },
  { path: 'survey', children: [{ path: '**', loadComponent: loadSurveyDetail }] },
];
