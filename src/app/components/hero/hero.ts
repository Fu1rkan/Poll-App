import { Component, output } from '@angular/core';

@Component({
  selector: 'app-hero',
  styleUrl: './hero.scss',
  templateUrl: './hero.html',
})
export class Hero {
  readonly newSurveyRequested = output<void>();
}
