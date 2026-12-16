import { TestBed } from '@angular/core/testing';
import { Hero } from './hero';

describe('Hero', () => {
  it('emits one request when New survey is clicked', () => {
    const fixture = TestBed.createComponent(Hero);
    const host = fixture.nativeElement as HTMLElement;
    let requests = 0;
    fixture.componentInstance.newSurveyRequested.subscribe(() => requests++);
    fixture.detectChanges();

    const button = host.querySelector('button')!;
    expect(button.textContent?.trim()).toBe('New survey');
    button.click();
    expect(requests).toBe(1);
  });
});
