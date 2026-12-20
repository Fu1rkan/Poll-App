import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  viewChild,
  viewChildren,
} from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  MAXIMUM_ANSWERS,
  MINIMUM_ANSWERS,
  requiredText,
  validAnswers,
} from '../../validators/survey-validators';

type QuestionGroup = FormGroup<{
  questionText: FormControl<string>;
  options: FormArray<FormControl<string>>;
  allowMultiple: FormControl<boolean>;
}>;

/** Creates a required answer field that resets to an empty string. */
function createAnswerControl(): FormControl<string> {
  return new FormControl('', { nonNullable: true, validators: requiredText });
}

/** Starts a single-choice question with two blank answer fields. */
export function createQuestionGroup(): QuestionGroup {
  return new FormGroup({
    questionText: new FormControl('', { nonNullable: true, validators: requiredText }),
    options: new FormArray(
      Array.from({ length: MINIMUM_ANSWERS }, createAnswerControl),
      validAnswers,
    ),
    allowMultiple: new FormControl(false, { nonNullable: true }),
  });
}

@Component({
  imports: [ReactiveFormsModule],
  selector: 'app-question-form',
  styleUrl: './question-form.scss',
  templateUrl: './question-form.html',
})
export class QuestionForm {
  readonly question = input.required<QuestionGroup>();
  readonly number = input.required<number>();
  readonly deleteRequested = output<void>();
  protected readonly options = computed(() => this.question().controls.options);
  protected readonly letters = 'ABCDEF'.slice(0, MAXIMUM_ANSWERS);
  private readonly injector = inject(Injector);
  private readonly answerInputs = viewChildren<ElementRef<HTMLInputElement>>('answerInput');
  private readonly questionInput =
    viewChild.required<ElementRef<HTMLInputElement>>('questionInput');

  /** Focuses newly added questions without moving focus when the editor opens. */
  constructor() {
    afterNextRender(() => {
      if (this.number() > 1) {
        this.questionInput().nativeElement.focus();
      }
    });
  }

  /** Tells screen reader users which answer will be cleared or removed. */
  protected answerActionLabel(index: number): string {
    const action = index < MINIMUM_ANSWERS ? 'Clear' : 'Remove';
    return `${action} answer ${this.letters[index]} for question ${this.number()}`;
  }

  /** Reports missing or duplicate answers only after field interaction. */
  protected answerError(index: number): string | null {
    const options = this.options();
    const option = options.at(index);
    if (!option.touched && !option.dirty) return null;
    if (option.invalid) return 'Enter an answer.';
    return options.getError('duplicates')?.[index] ? 'Answers must be unique.' : null;
  }

  /** Adds and focuses a new option while the question is below the answer limit. */
  protected addAnswer(): void {
    const options = this.options();
    if (options.length >= this.letters.length) return;

    options.push(createAnswerControl());
    options.markAsDirty();
    this.focusAnswer(options.length - 1);
  }

  /** Clears one of the first two answers or removes an additional option. */
  protected removeAnswer(index: number): void {
    const options = this.options();
    if (index < MINIMUM_ANSWERS) {
      options.at(index).reset();
      options.at(index).markAsTouched();
    } else {
      options.removeAt(index);
      options.markAsDirty();
    }
    this.focusAnswer(Math.min(index, options.length - 1));
  }

  /** Places focus on the intended answer after the list changes. */
  private focusAnswer(index: number): void {
    afterNextRender(() => this.answerInputs()[index]?.nativeElement.focus(), {
      injector: this.injector,
    });
  }
}
