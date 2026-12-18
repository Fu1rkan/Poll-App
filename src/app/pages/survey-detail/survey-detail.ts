import { DatePipe } from '@angular/common';
import { Component, inject, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ConfirmationOverlay } from '../../components/confirmation-overlay/confirmation-overlay';
import { CreateSurveyDialog } from '../../components/create-survey-dialog/create-survey-dialog';
import { Header } from '../../components/header/header';
import { SurveyService } from '../../services/survey-service';

@Component({
  imports: [Header, RouterLink, DatePipe, CreateSurveyDialog, ConfirmationOverlay],
  selector: 'app-survey-detail',
  styleUrl: './survey-detail.scss',
  templateUrl: './survey-detail.html',
})
export class SurveyDetail {
  private readonly router = inject(Router);
  protected readonly creatingSurvey = signal(false);
  protected readonly createdSurveyId = signal<string | null>(null);
  protected readonly letters = 'ABCDEF';
  private readonly surveyService = inject(SurveyService);
  private readonly id = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
  );
  protected readonly survey = resource({
    params: this.id,
    loader: ({ params, abortSignal }) => this.surveyService.getSurveyById(params, abortSignal),
  });

  protected openCreatedSurvey(id: string): void {
    this.createdSurveyId.set(null);
    void this.router.navigate(['/survey', id]);
  }
}
