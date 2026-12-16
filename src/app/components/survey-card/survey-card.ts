import { Component } from '@angular/core';
import { HighlightCard } from '../highlight-card/highlight-card';

@Component({
  selector: 'app-survey-card',
  styleUrl: './survey-card.scss',
  templateUrl: './survey-card.html',
})
export class SurveyCard extends HighlightCard {}
