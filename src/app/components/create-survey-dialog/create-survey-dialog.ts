import { AfterViewInit, Component, ElementRef, output, viewChild } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { surveyCategories, type SurveyCategory } from '../../models/survey-category';
import { Dropdown } from '../dropdown/dropdown';
import { createQuestionGroup, minimumAnswers, QuestionForm } from '../question-form/question-form';

@Component({
  imports: [Dropdown, QuestionForm, ReactiveFormsModule],
  selector: 'app-create-survey-dialog',
  styleUrl: './create-survey-dialog.scss',
  templateUrl: './create-survey-dialog.html',
})
export class CreateSurveyDialog implements AfterViewInit {
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly categories = Object.values(surveyCategories);
  protected readonly questions = new FormArray([createQuestionGroup()]);
  readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: Validators.required }),
    category: new FormControl<SurveyCategory | ''>('', {
      nonNullable: true,
      validators: Validators.required,
    }),
    endDate: new FormControl<string | null>(null),
    description: new FormControl<string | null>(null),
    questions: this.questions,
  });

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }

  protected addQuestion(): void {
    this.questions.push(createQuestionGroup());
  }

  protected removeQuestion(index: number): void {
    if (index === 0) {
      const first = this.questions.at(0);
      const options = first.controls.options;
      while (options.length > minimumAnswers) {
        options.removeAt(-1);
      }
      first.reset();
    } else {
      this.questions.removeAt(index);
    }
  }

  protected selectCategory(value: string): void {
    const category = this.categories.find((option) => option === value);
    if (category) {
      const control = this.form.controls.category;
      control.setValue(category);
      control.markAsDirty();
      control.markAsTouched();
    }
  }
}
