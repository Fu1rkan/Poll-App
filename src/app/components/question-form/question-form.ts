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
  maximumAnswers,
  minimumAnswers,
  requiredText,
  validAnswers,
} from '../../validators/survey-validators';

function createAnswerControl() {
  return new FormControl('', { nonNullable: true, validators: requiredText });
}

export function createQuestionGroup() {
  return new FormGroup({
    questionText: new FormControl('', { nonNullable: true, validators: requiredText }),
    options: new FormArray(
      Array.from({ length: minimumAnswers }, createAnswerControl),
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
  readonly question = input.required<ReturnType<typeof createQuestionGroup>>();
  readonly number = input.required<number>();
  readonly deleteRequested = output<void>();
  protected readonly options = computed(() => this.question().controls.options);
  protected readonly letters = 'ABCDEF'.slice(0, maximumAnswers);
  private readonly injector = inject(Injector);
  private readonly answerInputs = viewChildren<ElementRef<HTMLInputElement>>('answerInput');
  private readonly questionInput =
    viewChild.required<ElementRef<HTMLInputElement>>('questionInput');

  constructor() {
    afterNextRender(() => {
      if (this.number() > 1) {
        this.questionInput().nativeElement.focus();
      }
    });
  }

  protected answerActionLabel(index: number): string {
    const action = index < minimumAnswers ? 'Clear' : 'Remove';
    return `${action} answer ${this.letters[index]} for question ${this.number()}`;
  }

  protected answerError(index: number): string | null {
    const options = this.options();
    const option = options.at(index);
    if (!option.touched && !option.dirty) return null;
    if (option.invalid) return 'Enter an answer.';
    return options.getError('duplicates')?.[index] ? 'Answers must be unique.' : null;
  }

  protected addAnswer(): void {
    const options = this.options();
    if (options.length >= this.letters.length) return;

    options.push(createAnswerControl());
    options.markAsDirty();
    this.focusAnswer(options.length - 1);
  }

  protected removeAnswer(index: number): void {
    const options = this.options();
    if (index < minimumAnswers) {
      options.at(index).reset();
      options.at(index).markAsTouched();
    } else {
      options.removeAt(index);
      options.markAsDirty();
    }
    this.focusAnswer(Math.min(index, options.length - 1));
  }

  private focusAnswer(index: number): void {
    afterNextRender(() => this.answerInputs()[index]?.nativeElement.focus(), {
      injector: this.injector,
    });
  }
}
