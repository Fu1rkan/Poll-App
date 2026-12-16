import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { CreateSurveyInput } from '../../models/create-survey-input';
import { surveyCategories } from '../../models/survey-category';
import { CreateSurveyDialog } from './create-survey-dialog';

describe('CreateSurveyDialog', () => {
  let fixture: ComponentFixture<CreateSurveyDialog>;
  let host: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(CreateSurveyDialog);
    host = fixture.nativeElement;
    host.querySelector('dialog')!.showModal = vi.fn();
    fixture.detectChanges();
  });

  function fill(selector: string, value: string) {
    const field = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function click(selector: string) {
    host.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  }

  it('requires a title and one of the six survey categories', () => {
    const { form } = fixture.componentInstance;
    expect(form.controls.title.hasError('required')).toBe(true);
    expect(form.controls.category.hasError('required')).toBe(true);
    fill('#survey-name', 'Choose our next workshop');
    expect(form.valid).toBe(false);

    host.querySelector<HTMLButtonElement>('app-dropdown button')!.click();
    fixture.detectChanges();
    const options = host.querySelectorAll<HTMLButtonElement>('[role="option"]');
    expect(Array.from(options, (option) => option.textContent.trim())).toEqual(
      Object.values(surveyCategories),
    );
    options[0].click();
    fixture.detectChanges();

    const { questions, ...details } = form.getRawValue();
    expect(details).toEqual({
      title: 'Choose our next workshop',
      category: surveyCategories.team,
      endDate: null,
      description: null,
    } satisfies Omit<CreateSurveyInput, 'questions'>);
    expect(questions).toEqual([{ questionText: '', options: ['', ''], allowMultiple: false }]);
    expect(form.valid).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('.primary-button')?.disabled).toBe(true);
  });

  it('clears the first question, its answers and checkbox without touching the rest', () => {
    const { form } = fixture.componentInstance;
    const questions = form.controls.questions;
    fill('#survey-name', 'Team day');
    fill('#question-1', 'Which days suit you?');
    fill('.option:first-child input', 'Friday');
    fill('.option:last-child input', 'Saturday');
    click('.tertiary-button');
    fill('#answer-1-C', 'Sunday');
    click('app-question-form input[type="checkbox"]');
    const first = questions.at(0);
    expect(first.getRawValue()).toEqual({
      questionText: 'Which days suit you?',
      options: ['Friday', 'Saturday', 'Sunday'],
      allowMultiple: true,
    });

    click('.questions .secondary-button');
    expect(questions.at(1).getRawValue()).toEqual({
      questionText: '',
      options: ['', ''],
      allowMultiple: false,
    });
    const second = { questionText: 'Where?', options: ['Park', 'Office'], allowMultiple: true };
    questions.at(1).setValue(second);
    click('[aria-label="Clear question 1"]');

    expect(questions.at(0)).toBe(first);
    expect(questions.getRawValue()).toEqual([
      { questionText: '', options: ['', ''], allowMultiple: false },
      second,
    ]);
    expect(form.controls.title.value).toBe('Team day');
    expect(host.querySelectorAll('app-question-form:first-child .option')).toHaveLength(2);
    expect(first.pristine).toBe(true);
    expect(first.untouched).toBe(true);
  });

  it('keeps answer fields and multiple selection independent for each question', () => {
    const { questions } = fixture.componentInstance.form.controls;
    click('.questions .secondary-button');
    click('app-question-form:nth-child(2) .tertiary-button');
    fill('#answer-2-C', 'Both');
    click('app-question-form:nth-child(2) input[type="checkbox"]');
    expect(questions.at(0).getRawValue()).toEqual({
      questionText: '',
      options: ['', ''],
      allowMultiple: false,
    });
    expect(questions.at(1).getRawValue()).toEqual({
      questionText: '',
      options: ['', '', 'Both'],
      allowMultiple: true,
    });
    click('app-question-form:first-child input[type="checkbox"]');
    click('app-question-form:nth-child(2) input[type="checkbox"]');
    expect(questions.getRawValue().map((question) => question.allowMultiple)).toEqual([
      true,
      false,
    ]);
    expect(questions.at(1).controls.options.getRawValue()).toEqual(['', '', 'Both']);
  });

  it('renumbers the surviving questions and keeps their inputs when removing the middle one', () => {
    const { questions } = fixture.componentInstance.form.controls;
    const headings = () =>
      Array.from(host.querySelectorAll('.question-heading label'), (label) =>
        label.textContent.trim(),
      );

    fill('#question-1', 'When?');
    click('.questions .secondary-button');
    click('.questions .secondary-button');
    expect(headings()).toEqual(['1. Question', '2. Question', '3. Question']);
    const last = questions.at(2);
    const lastInput = host.querySelector<HTMLInputElement>('#question-3')!;
    last.setValue({
      questionText: 'What time?',
      options: ['Morning', 'Evening'],
      allowMultiple: true,
    });
    const before = questions.getRawValue();
    click('[aria-label="Remove question 2"]');

    expect(headings()).toEqual(['1. Question', '2. Question']);
    expect(questions.getRawValue()).toEqual([before[0], before[2]]);
    expect(questions.at(1)).toBe(last);
    expect(host.querySelector('#question-2')).toBe(lastInput);
    expect(lastInput.value).toBe('What time?');
    click('[aria-label="Remove question 2"]');
    expect(headings()).toEqual(['1. Question']);
    click('[aria-label="Clear question 1"]');
    expect(questions.length).toBe(1);
    expect(host.querySelector<HTMLButtonElement>('.primary-button')?.disabled).toBe(true);
  });

  it('clears only the field next to each delete icon', () => {
    const { form } = fixture.componentInstance;
    fill('#survey-name', 'Team day');
    fill('#end-date', '2027-01-21');
    fill('#survey-description', 'Pick a time to meet.');
    form.controls.category.setValue(surveyCategories.team);
    const details = form.getRawValue();
    expect(details.endDate).toBe('2027-01-21');
    expect(details.description).toBe('Pick a time to meet.');

    for (const name of ['title', 'endDate', 'description'] as const) {
      form.setValue(details);
      const field = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        `[formControlName="${name}"]`,
      )!;
      field.closest('.field')!.querySelector('button')!.click();
      fixture.detectChanges();
      expect(field.value).toBe('');
      expect(form.getRawValue()).toEqual({ ...details, [name]: name === 'title' ? '' : null });
    }
  });
});
