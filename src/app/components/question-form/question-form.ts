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

export const minimumAnswers = 2;

function createAnswerControl() {
  return new FormControl('', { nonNullable: true });
}

export function createQuestionGroup() {
  return new FormGroup({
    questionText: new FormControl('', { nonNullable: true }),
    options: new FormArray(Array.from({ length: minimumAnswers }, createAnswerControl)),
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
  protected readonly letters = 'ABCDEF';
  protected readonly fixedAnswerCount = minimumAnswers;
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
