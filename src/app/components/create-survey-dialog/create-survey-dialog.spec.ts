import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { vi } from 'vitest';
import type { CreateSurveyInput } from '../../models/create-survey-input';
import { SURVEY_CATEGORIES } from '../../models/survey-category';
import { SurveyService } from '../../services/survey-service';
import { CreateSurveyDialog } from './create-survey-dialog';

describe('CreateSurveyDialog', () => {
  let fixture: ComponentFixture<CreateSurveyDialog>;
  let host: HTMLElement;
  const createSurvey = vi.fn<SurveyService['createSurvey']>();
  const created = vi.fn();
  const emptyQuestion = { questionText: '', options: ['', ''], allowMultiple: false };
  const details = {
    title: 'Team lunch',
    description: null,
    category: SURVEY_CATEGORIES.team,
    endDate: null,
  } satisfies Omit<CreateSurveyInput, 'questions'>;
  let dialog: HTMLDialogElement;
  let form: CreateSurveyDialog['form'];
  type Draft = ReturnType<typeof form.getRawValue>;
  let publish: HTMLButtonElement;

  beforeEach(() => {
    createSurvey.mockReset().mockResolvedValue('new-survey');
    TestBed.overrideProvider(SurveyService, { useValue: { createSurvey } });
    fixture = TestBed.createComponent(CreateSurveyDialog);
    host = fixture.nativeElement;
    form = fixture.componentInstance.form;
    created.mockClear();
    fixture.componentInstance.surveyCreated.subscribe(created);
    dialog = host.querySelector('dialog')!;
    publish = host.querySelector<HTMLButtonElement>('.primary-button')!;
    dialog.showModal = vi.fn(() => dialog.setAttribute('open', ''));
    dialog.close = vi.fn();
    fixture.detectChanges();
  });

  function fill(selector: string, value: string): void {
    const field = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function click(selector: string): void {
    host.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  }

  function selectFirstCategory(): void {
    click('app-dropdown button');
    click('app-dropdown [role="option"]');
  }

  function fillValidSurvey(): void {
    fill('#survey-name', ' Team lunch ');
    selectFirstCategory();
    fill('#question-1', ' Which day? ');
    fill('#answer-1-A', ' Friday ');
    fill('#answer-1-B', 'Saturday ');
  }

  function expectPublishEnabled(enabled: boolean): void {
    expect(form.valid).toBe(enabled);
    expect(publish.disabled).toBe(!enabled);
  }

  it('requires a title and one of the six survey categories', () => {
    expect(form.controls.title.hasError('required')).toBe(true);
    expect(form.controls.category.hasError('required')).toBe(true);
    fill('#survey-name', 'Choose our next workshop');
    expect(form.valid).toBe(false);

    click('app-dropdown button');
    const options = host.querySelectorAll<HTMLButtonElement>('[role="option"]');
    const labels = Array.from(options, (option) => option.textContent.trim());
    expect(labels).toEqual(Object.values(SURVEY_CATEGORIES));
  });

  it('starts with one empty question and enables publishing after it is filled', () => {
    fill('#survey-name', details.title);
    selectFirstCategory();
    expect(form.getRawValue()).toEqual({ ...details, questions: [emptyQuestion] });
    expect(form.controls.title.valid).toBe(true);
    expect(form.controls.category.valid).toBe(true);
    expectPublishEnabled(false);
    fill('#question-1', 'What should we learn?');
    fill('#answer-1-A', 'Angular');
    fill('#answer-1-B', 'TypeScript');
    expectPublishEnabled(true);
  });

  it('enables publishing only for categories in the survey list', () => {
    fillValidSurvey();
    const category: FormControl<string> = form.controls.category;
    const invalid = ['', '  ', 'All Surveys', 'Team activities', 'Other'];
    for (const name of [...invalid, ...Object.values(SURVEY_CATEGORIES)]) {
      category.setValue(name);
      fixture.detectChanges();
      expectPublishEnabled(!invalid.includes(name));
    }
  });

  it('only shows errors after interaction and clears them as the user types', () => {
    expect(host.querySelector('.field-error')).toBeNull();
    host.querySelector('#survey-name')!.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(host.querySelector('#survey-name-error')?.textContent).toContain('Enter a survey name.');
    expect(host.querySelectorAll('.field-error')).toHaveLength(1);
    fill('#survey-name', 'Test');
    expect(host.querySelector('.field-error')).toBeNull();
    click('app-dropdown button');
    click('app-dropdown button');
    expect(host.querySelector('app-dropdown .field-error')?.textContent).toBe('Choose a category.');
    selectFirstCategory();
    expect(host.querySelector('.field-error')).toBeNull();
  });

  it('rejects whitespace in every required text field, including newly added answers', () => {
    fillValidSurvey();
    click('.tertiary-button');
    expectPublishEnabled(false);
    expect(host.querySelector('#answer-error-1-C')).toBeNull();
    fill('#answer-1-C', 'Sunday');
    const fields = ['#survey-name', '#question-1', '#answer-1-A', '#answer-1-B', '#answer-1-C'];
    for (const selector of fields) {
      fill(selector, '   ');
      expectPublishEnabled(false);
      expect(host.querySelector(selector)?.getAttribute('aria-invalid')).toBe('true');
      fill(selector, 'Valid ' + selector);
      expectPublishEnabled(true);
      expect(host.querySelector('.field-error')).toBeNull();
    }
    click('[aria-label="Clear answer A for question 1"]');
    expectPublishEnabled(false);
    expect(host.querySelector('#answer-error-1-A')?.textContent).toContain('Enter an answer.');
  });

  it('checks trimmed answers case-insensitively after edits and removals', () => {
    fillValidSurvey();
    fill('#answer-1-B', '  fRiDaY');
    expectPublishEnabled(false);
    expect(host.querySelectorAll('.option .field-error')).toHaveLength(2);
    fill('#answer-1-A', 'Monday');
    expectPublishEnabled(true);
    expect(host.querySelector('.field-error')).toBeNull();

    click('.tertiary-button');
    fill('#answer-1-C', 'monday');
    expectPublishEnabled(false);
    click('[aria-label="Remove answer C for question 1"]');
    expectPublishEnabled(true);
    expect(host.querySelector('.field-error')).toBeNull();
  });

  it('accepts matching answers across questions and revalidates after removal', () => {
    fillValidSurvey();
    click('.questions .secondary-button');
    expectPublishEnabled(false);
    fill('#question-2', 'Which day is your second choice?');
    fill('#answer-2-A', 'Friday');
    fill('#answer-2-B', 'Saturday');
    expectPublishEnabled(true);
    fill('#answer-2-B', 'FRIDAY');
    expectPublishEnabled(false);
    click('[aria-label="Remove question 2"]');
    expectPublishEnabled(true);
  });

  it('enforces the question and answer counts even for programmatic changes', () => {
    fillValidSurvey();
    const questions = form.controls.questions;
    const options = questions.at(0).controls.options;
    options.removeAt(1);
    expect(options.hasError('answerCount')).toBe(true);
    for (let i = 2; i <= 7; i++) {
      options.push(new FormControl('Answer ' + i, { nonNullable: true }));
      expect(options.valid).toBe(i <= 6);
    }
    options.clear();
    expect(options.hasError('answerCount')).toBe(true);
    questions.clear();
    expect(questions.hasError('required')).toBe(true);
    expect(form.valid).toBe(false);
  });

  it('rejects invalid date strings and impossible calendar dates', () => {
    const date = form.controls.endDate;
    for (const value of ['not-a-date', '2028-13-01', '2029-02-29', '2028-02-30', '2028-02-00']) {
      date.setValue(value);
      expect(date.hasError('invalidDate')).toBe(true);
    }
  });

  it('allows today, leap day and no deadline but rejects past dates', ({ onTestFinished }) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    vi.setSystemTime(new Date(2028, 1, 28, 23, 55));
    fillValidSurvey();
    fill('#end-date', '2028-02-27');
    expectPublishEnabled(false);
    const error = host.querySelector('#end-date-error');
    expect(error?.textContent).toContain('Choose today or a later date.');
    fill('#end-date', '2028-02-28');
    expectPublishEnabled(true);
    fill('#end-date', '2028-02-29');
    expectPublishEnabled(true);
    click('[aria-label="Clear end date"]');
    expectPublishEnabled(true);
    expect(host.querySelector('#end-date-error')).toBeNull();
  });

  it('ignores a forced submission of an invalid survey', () => {
    host.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(createSurvey).not.toHaveBeenCalled();
  });

  it('publishes trimmed values and returns the ID before closing', async () => {
    fillValidSurvey();
    fill('#survey-description', '   ');
    click('.primary-button');
    expect(createSurvey).toHaveBeenCalledWith({
      ...details,
      questions: [
        { questionText: 'Which day?', options: ['Friday', 'Saturday'], allowMultiple: false },
      ],
    } satisfies CreateSurveyInput);
    await fixture.whenStable();
    expect(created).toHaveBeenCalledWith('new-survey');
    expect(dialog.close).toHaveBeenCalledTimes(1);
  });

  it('blocks edits and dismissal while publishing', async () => {
    fillValidSurvey();
    expect(dialog.dispatchEvent(new Event('cancel', { cancelable: true }))).toBe(true);
    click('.primary-button');
    expect(publish.textContent.trim()).toBe('Publishing...');
    expect(publish.disabled).toBe(true);
    expect(host.querySelector('form')!.inert).toBe(true);
    expect(dialog.getAttribute('closedby')).toBe('none');
    expect(dialog.querySelector<HTMLButtonElement>('[aria-label="Cancel"]')!.disabled).toBe(true);
    expect(dialog.dispatchEvent(new Event('cancel', { cancelable: true }))).toBe(false);
    click('[aria-label="Cancel"]');
    expect(dialog.close).not.toHaveBeenCalled();
    await fixture.whenStable();
    expect(dialog.close).toHaveBeenCalledTimes(1);
  });

  it('ignores repeated clicks and submit events while publishing', async () => {
    fillValidSurvey();
    click('.primary-button');
    publish.click();
    host.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(createSurvey).toHaveBeenCalledTimes(1);
    expect(dialog.close).not.toHaveBeenCalled();
    await fixture.whenStable();
    expect(dialog.close).toHaveBeenCalledTimes(1);
  });

  function fillDetailedDraft(): Draft {
    fillValidSurvey();
    fill('#survey-description', ' Pick a day. ');
    fill('#end-date', '2099-06-05');
    click('.multiple input');
    click('.tertiary-button');
    fill('#answer-1-C', ' Sunday ');
    click('.questions .secondary-button');
    fill('#question-2', 'Where?');
    fill('#answer-2-A', 'Office');
    fill('#answer-2-B', 'Park');
    return form.getRawValue();
  }

  async function failPublish(): Promise<Draft> {
    createSurvey.mockRejectedValueOnce(new Error('Internal database error'));
    const draft = fillDetailedDraft();
    expectPublishEnabled(true);
    click('.primary-button');
    await fixture.whenStable();
    fixture.detectChanges();
    return draft;
  }

  it('keeps the complete draft editable after a failure without automatic retry', async () => {
    const draft = await failPublish();
    const alert = host.querySelector('footer [role="alert"]');
    expect(alert?.textContent).toContain("We couldn't publish");
    expect(dialog.close).not.toHaveBeenCalled();
    expect(dialog.getAttribute('closedby')).toBe('any');
    expect(host.querySelector('form')!.inert).toBe(false);
    expect(document.activeElement).toBe(publish);
    expect(form.getRawValue()).toEqual(draft);
    expect(createSurvey).toHaveBeenCalledTimes(1);
    expect(created).not.toHaveBeenCalled();
    expectPublishEnabled(true);
  });

  it('publishes the updated draft on manual retry', async () => {
    await failPublish();
    fill('#survey-name', ' Updated title ');
    click('.primary-button');
    expect(host.querySelector('footer [role="alert"]')).toBeNull();
    await fixture.whenStable();
    expect(createSurvey).toHaveBeenCalledTimes(2);
    const [retry] = createSurvey.mock.calls[1];
    expect(retry.title).toBe('Updated title');
    expect(retry.description).toBe('Pick a day.');
    expect(retry.endDate).toBe(new Date(2099, 5, 5, 23, 59, 59, 999).toISOString());
    expect(retry.questions[0].allowMultiple).toBe(true);
    expect(retry.questions[0].options).toEqual(['Friday', 'Saturday', 'Sunday']);
    expect(retry.questions[1].questionText).toBe('Where?');
    expect(created).toHaveBeenCalledWith('new-survey');
    expect(dialog.close).toHaveBeenCalledTimes(1);
  });

  function fillFirstQuestion(): typeof form.controls.questions.controls[number] {
    fillValidSurvey();
    click('.tertiary-button');
    fill('#answer-1-C', 'Sunday');
    click('.multiple input');
    const first = form.controls.questions.at(0);
    expect(first.getRawValue()).toEqual({
      questionText: ' Which day? ',
      options: [' Friday ', 'Saturday ', 'Sunday'],
      allowMultiple: true,
    });
    return first;
  }

  it('clears the first question, its answers and checkbox without touching the rest', () => {
    const questions = form.controls.questions;
    const first = fillFirstQuestion();
    click('.questions .secondary-button');
    expect(questions.at(1).getRawValue()).toEqual(emptyQuestion);
    const second = { questionText: 'Where?', options: ['Park', 'Office'], allowMultiple: true };
    questions.at(1).setValue(second);
    click('[aria-label="Clear question 1"]');

    expect(questions.at(0)).toBe(first);
    expect(questions.getRawValue()).toEqual([emptyQuestion, second]);
    expect(form.controls.title.value).toBe(' Team lunch ');
    expect(host.querySelectorAll('app-question-form:first-child .option')).toHaveLength(2);
    expect(first.pristine).toBe(true);
    expect(first.untouched).toBe(true);
  });

  it('keeps answer fields and multiple selection independent for each question', () => {
    const { questions } = form.controls;
    click('.questions .secondary-button');
    click('app-question-form:nth-child(2) .tertiary-button');
    fill('#answer-2-C', 'Both');
    click('app-question-form:nth-child(2) input[type="checkbox"]');
    expect(questions.at(0).getRawValue()).toEqual(emptyQuestion);
    expect(questions.at(1).getRawValue()).toEqual({
      questionText: '',
      options: ['', '', 'Both'],
      allowMultiple: true,
    });
    click('app-question-form:first-child input[type="checkbox"]');
    click('app-question-form:nth-child(2) input[type="checkbox"]');
    const modes = questions.getRawValue().map((question) => question.allowMultiple);
    expect(modes).toEqual([true, false]);
    expect(questions.at(1).controls.options.getRawValue()).toEqual(['', '', 'Both']);
  });

  function headings(): string[] {
    const labels = host.querySelectorAll('.question-heading label');
    return Array.from(labels, (label) => label.textContent.trim());
  }

  it('renumbers the surviving questions and keeps their inputs when removing the middle one', () => {
    const { questions } = form.controls;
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
  });

  it('always keeps the first question after removing and clearing questions', () => {
    const { questions } = form.controls;
    fillValidSurvey();
    click('.questions .secondary-button');
    click('[aria-label="Remove question 2"]');
    expect(headings()).toEqual(['1. Question']);
    click('[aria-label="Clear question 1"]');
    expect(questions.length).toBe(1);
    expect(publish.disabled).toBe(true);
  });

  it('clears only the field next to each delete icon', () => {
    fill('#survey-name', 'Team day');
    fill('#end-date', '2027-01-21');
    fill('#survey-description', 'Pick a time to meet.');
    form.controls.category.setValue(SURVEY_CATEGORIES.team);
    const before = form.getRawValue();
    expect(before.endDate).toBe('2027-01-21');
    expect(before.description).toBe('Pick a time to meet.');

    for (const name of ['title', 'endDate', 'description'] as const) {
      form.setValue(before);
      const field = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        `[formControlName="${name}"]`,
      )!;
      field.closest('.field')!.querySelector('button')!.click();
      fixture.detectChanges();
      expect(field.value).toBe('');
      expect(form.getRawValue()).toEqual({ ...before, [name]: name === 'title' ? '' : null });
    }
  });
});
