import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { vi } from 'vitest';
import type { CreateSurveyInput } from '../../models/create-survey-input';
import { surveyCategories } from '../../models/survey-category';
import { SurveyService } from '../../services/survey-service';
import { CreateSurveyDialog } from './create-survey-dialog';

describe('CreateSurveyDialog', () => {
  let fixture: ComponentFixture<CreateSurveyDialog>;
  let host: HTMLElement;
  const createSurvey = vi.fn<SurveyService['createSurvey']>();

  beforeEach(() => {
    createSurvey.mockReset().mockResolvedValue('new-survey');
    TestBed.overrideProvider(SurveyService, { useValue: { createSurvey } });
    fixture = TestBed.createComponent(CreateSurveyDialog);
    host = fixture.nativeElement;
    const dialog = host.querySelector('dialog')!;
    dialog.showModal = vi.fn(() => {
      dialog.open = true;
    });
    dialog.close = vi.fn();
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

  function fillValidSurvey() {
    fill('#survey-name', ' Team lunch ');
    click('app-dropdown button');
    click('app-dropdown [role="option"]');
    fill('#question-1', ' Which day? ');
    fill('#answer-1-A', ' Friday ');
    fill('#answer-1-B', 'Saturday ');
  }

  function expectPublishEnabled(enabled: boolean) {
    expect(fixture.componentInstance.form.valid).toBe(enabled);
    expect(host.querySelector<HTMLButtonElement>('.primary-button')!.disabled).toBe(!enabled);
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
    const category: FormControl<string> = fixture.componentInstance.form.controls.category;
    for (const name of ['', '  ', 'All Surveys', 'Team activities', 'Other']) {
      category.setValue(name);
      fixture.detectChanges();
      expectPublishEnabled(false);
    }
    for (const name of Object.values(surveyCategories)) {
      category.setValue(name);
      fixture.detectChanges();
      expectPublishEnabled(true);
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
    click('app-dropdown button');
    click('app-dropdown [role="option"]');
    expect(host.querySelector('.field-error')).toBeNull();
  });

  it('rejects whitespace in every required text field, including newly added answers', () => {
    fillValidSurvey();
    click('.tertiary-button');
    expectPublishEnabled(false);
    expect(host.querySelector('#answer-error-1-C')).toBeNull();
    fill('#answer-1-C', 'Sunday');
    for (const selector of [
      '#survey-name',
      '#question-1',
      '#answer-1-A',
      '#answer-1-B',
      '#answer-1-C',
    ]) {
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

  it('checks trimmed answers case-insensitively and only within the same question', () => {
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

    click('.questions .secondary-button');
    expectPublishEnabled(false);
    fill('#question-2', 'Which day is your second choice?');
    fill('#answer-2-A', 'Monday');
    fill('#answer-2-B', 'Friday');
    expectPublishEnabled(true);
    fill('#answer-2-B', 'MONDAY');
    expectPublishEnabled(false);
    click('[aria-label="Remove question 2"]');
    expectPublishEnabled(true);
  });

  it('enforces the question and answer counts even for programmatic changes', () => {
    fillValidSurvey();
    const questions = fixture.componentInstance.form.controls.questions;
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
    expect(fixture.componentInstance.form.valid).toBe(false);
  });

  it('accepts today and real future dates, but rejects past and impossible dates', ({
    onTestFinished,
  }) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    vi.setSystemTime(new Date(2028, 1, 28, 23, 55));
    fillValidSurvey();
    const date = fixture.componentInstance.form.controls.endDate;
    for (const value of ['not-a-date', '2028-13-01', '2029-02-29', '2028-02-30', '2028-02-00']) {
      date.setValue(value);
      expect(date.hasError('invalidDate')).toBe(true);
    }
    fill('#end-date', '2028-02-27');
    expectPublishEnabled(false);
    expect(host.querySelector('#end-date-error')?.textContent).toContain(
      'Choose today or a later date.',
    );
    fill('#end-date', '2028-02-28');
    expectPublishEnabled(true);
    fill('#end-date', '2028-02-29');
    expectPublishEnabled(true);
    click('[aria-label="Clear end date"]');
    expectPublishEnabled(true);
    expect(host.querySelector('#end-date-error')).toBeNull();
  });

  it('publishes only valid surveys and returns the ID before closing', async () => {
    const created = vi.fn();
    fixture.componentInstance.surveyCreated.subscribe(created);
    host.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(createSurvey).not.toHaveBeenCalled();
    fillValidSurvey();
    fill('#survey-description', '   ');
    click('.primary-button');
    expect(createSurvey).toHaveBeenCalledWith({
      title: 'Team lunch',
      description: null,
      category: surveyCategories.team,
      endDate: null,
      questions: [
        { questionText: 'Which day?', options: ['Friday', 'Saturday'], allowMultiple: false },
      ],
    } satisfies CreateSurveyInput);
    await fixture.whenStable();
    expect(created).toHaveBeenCalledWith('new-survey');
    expect(host.querySelector('dialog')!.close).toHaveBeenCalledTimes(1);
  });

  it('blocks duplicate submissions, edits and dismissal while publishing', async () => {
    fillValidSurvey();
    const dialog = host.querySelector('dialog')!;
    expect(dialog.dispatchEvent(new Event('cancel', { cancelable: true }))).toBe(true);
    const form = host.querySelector('form')!;
    const publish = host.querySelector<HTMLButtonElement>('.primary-button')!;
    click('.primary-button');
    expect(publish.textContent.trim()).toBe('Publishing...');
    expect(publish.disabled).toBe(true);
    expect(form.inert).toBe(true);
    expect(dialog.getAttribute('closedby')).toBe('none');
    expect(dialog.querySelector<HTMLButtonElement>('[aria-label="Cancel"]')!.disabled).toBe(true);
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    click('[aria-label="Cancel"]');
    publish.click();
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(createSurvey).toHaveBeenCalledTimes(1);
    expect(dialog.close).not.toHaveBeenCalled();
    await fixture.whenStable();
    expect(dialog.close).toHaveBeenCalledTimes(1);
  });

  it('keeps the complete draft after a failure and allows a manual retry', async () => {
    createSurvey.mockRejectedValueOnce(new Error('Internal database error'));
    const created = vi.fn();
    fixture.componentInstance.surveyCreated.subscribe(created);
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
    const draft = fixture.componentInstance.form.getRawValue();
    expectPublishEnabled(true);
    click('.primary-button');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('footer [role="alert"]')?.textContent).toContain(
      "We couldn't publish",
    );
    expect(host.querySelector('dialog')!.close).not.toHaveBeenCalled();
    expect(host.querySelector('dialog')!.getAttribute('closedby')).toBe('any');
    expect(host.querySelector('form')!.inert).toBe(false);
    expect(document.activeElement).toBe(host.querySelector('.primary-button'));
    expect(fixture.componentInstance.form.getRawValue()).toEqual(draft);
    expect(createSurvey).toHaveBeenCalledTimes(1);
    expect(created).not.toHaveBeenCalled();
    expectPublishEnabled(true);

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
    expect(host.querySelector('dialog')!.close).toHaveBeenCalledTimes(1);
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
