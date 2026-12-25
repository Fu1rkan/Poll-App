import { ComponentFixture, TestBed } from '@angular/core/testing';
import { createQuestionGroup, QuestionForm } from './question-form';

describe('QuestionForm', () => {
  let fixture: ComponentFixture<QuestionForm>;
  let host: HTMLElement;
  let question: ReturnType<typeof createQuestionGroup>;
  let add: HTMLButtonElement;

  beforeEach(() => {
    question = createQuestionGroup();
    fixture = TestBed.createComponent(QuestionForm);
    fixture.componentRef.setInput('question', question);
    fixture.componentRef.setInput('number', 1);
    fixture.detectChanges();
    host = fixture.nativeElement;
    add = host.querySelector<HTMLButtonElement>('.tertiary-button')!;
  });

  function click(button: HTMLButtonElement): void {
    button.click();
    fixture.detectChanges();
  }

  function remove(letter: string): void {
    click(host.querySelector<HTMLButtonElement>(`#answer-1-${letter} + button`)!);
  }

  function labels(): string[] {
    return Array.from(host.querySelectorAll('.option label'), (label) => label.textContent.trim());
  }

  it('starts with two answers, focuses each new input and stops at six', () => {
    const options = question.controls.options;
    expect(options.getRawValue()).toEqual(['', '']);
    expect(labels()).toEqual(['A.', 'B.']);
    for (const letter of ['C', 'D', 'E', 'F']) {
      expect(add.disabled).toBe(false);
      const count = options.length;
      click(add);
      expect(options.length).toBe(count + 1);
      expect(document.activeElement).toBe(host.querySelector(`#answer-1-${letter}`));
    }

    expect(labels()).toEqual(['A.', 'B.', 'C.', 'D.', 'E.', 'F.']);
    expect(host.textContent).toContain('You can add up to 6 answer fields.');
    expect(add.disabled).toBe(true);
    click(add);
    expect(options.length).toBe(6);
    remove('F');
    expect(add.disabled).toBe(false);
    expect(options.length).toBe(5);
  });

  it('clears A and B in place even when other answers exist', () => {
    const options = question.controls.options;
    click(add);
    options.setValue(['Monday', 'Tuesday', 'Friday']);
    remove('A');
    expect(options.getRawValue()).toEqual(['', 'Tuesday', 'Friday']);
    remove('B');
    expect(options.getRawValue()).toEqual(['', '', 'Friday']);
    remove('C');
    remove('A');
    remove('B');
    expect(options.getRawValue()).toEqual(['', '']);
    expect(labels()).toEqual(['A.', 'B.']);
  });

  it('relabels the remaining inputs without losing their control bindings', () => {
    const options = question.controls.options;
    click(add);
    click(add);
    click(add);
    options.setValue(['Park', 'Beach', 'Office', 'Cafe', 'Museum']);
    const fourth = options.at(3);
    const input = host.querySelector<HTMLInputElement>('#answer-1-D')!;
    remove('C');
    expect(labels()).toEqual(['A.', 'B.', 'C.', 'D.']);
    expect(options.getRawValue()).toEqual(['Park', 'Beach', 'Cafe', 'Museum']);
    expect(options.at(2)).toBe(fourth);
    expect(host.querySelector('#answer-1-C')).toBe(input);
    input.value = 'Garden';
    input.dispatchEvent(new Event('input'));
    click(add);
    expect(options.getRawValue()).toEqual(['Park', 'Beach', 'Garden', 'Museum', '']);
  });
});
