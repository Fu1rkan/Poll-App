import { TestBed } from '@angular/core/testing';
import { createSampleSurveys } from '../../pages/home/sample-surveys';
import { HighlightCard } from './highlight-card';

describe('HighlightCard', () => {
  it('displays the survey and emits its ID when selected', () => {
    const fixture = TestBed.createComponent(HighlightCard);
    const [survey] = createSampleSurveys();
    const selected: string[] = [];
    fixture.componentRef.setInput('survey', survey);
    fixture.componentInstance.surveySelected.subscribe((id) => selected.push(id));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const button = host.querySelector('button')!;
    expect(button.textContent).toContain(survey.category);
    expect(button.textContent).toContain(survey.title);
    expect(button.querySelector('time')?.getAttribute('datetime')).toBe(survey.endDate);
    button.click();
    expect(selected).toEqual([survey.id]);
  });
});
