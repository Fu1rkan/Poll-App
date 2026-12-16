import { TestBed } from '@angular/core/testing';
import { createSampleSurveys } from '../../pages/home/sample-surveys';
import { SurveyList } from './survey-list';

describe('SurveyList', () => {
  it('explains which list is empty', () => {
    const fixture = TestBed.createComponent(SurveyList);
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('surveys', []);
    fixture.detectChanges();
    expect(host.querySelector('[role="status"]')?.textContent).toBe('No active surveys available.');

    fixture.componentRef.setInput('status', 'past');
    fixture.detectChanges();
    expect(host.querySelector('[role="status"]')?.textContent).toBe('No past surveys available.');
  });

  it('shows the remaining time or an open deadline and forwards the selected ID', () => {
    const fixture = TestBed.createComponent(SurveyList);
    const host = fixture.nativeElement as HTMLElement;
    const surveys = createSampleSurveys();
    const selected: string[] = [];
    fixture.componentRef.setInput('surveys', surveys.slice(0, 4));
    fixture.componentRef.setInput('now', Date.now());
    fixture.componentInstance.surveySelected.subscribe((id) => selected.push(id));
    fixture.detectChanges();

    const cards = host.querySelectorAll('button');
    expect(cards[0].textContent).toContain('Ends in 3 Days');
    expect(cards[1].textContent).toContain('Ends in 1 Day');
    expect(cards[3].textContent).toContain('No end date');
    expect(cards[3].querySelector('time')).toBeNull();
    cards[3].click();
    expect(selected).toEqual([surveys[3].id]);
  });
});
