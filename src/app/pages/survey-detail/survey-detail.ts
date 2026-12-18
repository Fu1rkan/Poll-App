import { Component, inject, resource } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Header } from '../../components/header/header';
import { SurveyService } from '../../services/survey-service';

@Component({
  imports: [Header, RouterLink],
  selector: 'app-survey-detail',
  styleUrl: './survey-detail.scss',
  templateUrl: './survey-detail.html',
})
export class SurveyDetail {
  private readonly surveyService = inject(SurveyService);
  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
  );
  protected readonly survey = resource({
    params: this.id,
    loader: ({ params, abortSignal }) => this.surveyService.getSurveyById(params, abortSignal),
  });
}
