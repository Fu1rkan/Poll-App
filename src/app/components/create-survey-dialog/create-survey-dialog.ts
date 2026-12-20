import {
  afterNextRender,
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  Injector,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import type { CreateQuestionInput, CreateSurveyInput } from '../../models/create-survey-input';
import { SURVEY_CATEGORIES, type SurveyCategory } from '../../models/survey-category';
import { SurveyService } from '../../services/survey-service';
import {
  endOfDay,
  hasValidAnswerCount,
  MINIMUM_ANSWERS,
  requiredText,
  validCategory,
  validEndDate,
} from '../../validators/survey-validators';
import { Dropdown } from '../dropdown/dropdown';
import { createQuestionGroup, QuestionForm } from '../question-form/question-form';

@Component({
  imports: [Dropdown, QuestionForm, ReactiveFormsModule],
  selector: 'app-create-survey-dialog',
  styleUrl: './create-survey-dialog.scss',
  templateUrl: './create-survey-dialog.html',
})
export class CreateSurveyDialog implements AfterViewInit {
  readonly closed = output<void>();
  readonly surveyCreated = output<string>();
  private readonly surveyService = inject(SurveyService);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly dateInput = viewChild<ElementRef<HTMLInputElement>>('dateInput');
  private readonly publishButton =
    viewChild.required<ElementRef<HTMLButtonElement>>('publishButton');
  protected readonly publishState = signal<'idle' | 'publishing' | 'error'>('idle');
  protected readonly categories = Object.values(SURVEY_CATEGORIES);
  protected readonly questions = new FormArray([createQuestionGroup()], Validators.required);
  readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: requiredText }),
    category: new FormControl<SurveyCategory | ''>('', {
      nonNullable: true,
      validators: [Validators.required, validCategory],
    }),
    endDate: new FormControl<string | null>(null, (control) =>
      this.dateInput()?.nativeElement.validity.badInput
        ? { invalidDate: true }
        : validEndDate(control),
    ),
    description: new FormControl<string | null>(null),
    questions: this.questions,
  });

  /** Opens the survey editor with keyboard focus inside the dialog. */
  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }

  /** Keeps form controls clickable when validation messages appear. */
  protected keepClickTargetStable(event: MouseEvent): void {
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>('button, input[type="checkbox"], label');
    if (!target || !this.dialog().nativeElement.querySelector('.input-field.ng-invalid:focus'))
      return;

    // A blur error can otherwise move the target between mouse down and mouse up.
    if (event.type === 'mousedown') {
      event.preventDefault();
    } else {
      target.focus();
    }
  }

  /** Publishes a valid draft once and closes the dialog only after confirmation. */
  protected async publish(): Promise<void> {
    if (this.publishState() === 'publishing') return;
    const survey = this.prepareSurvey();
    if (!survey) return;

    this.publishState.set('publishing');
    let surveyId: string;
    try {
      surveyId = await this.surveyService.createSurvey(survey);
    } catch {
      return this.handlePublishError();
    }

    this.surveyCreated.emit(surveyId);
    this.dialog().nativeElement.close();
  }

  /** Keeps the draft intact and returns focus to Publish for a manual retry. */
  private handlePublishError(): void {
    this.publishState.set('error');
    afterNextRender(() => this.publishButton().nativeElement.focus(), {
      injector: this.injector,
    });
  }

  /** Rechecks the deadline and prepares a valid draft for publication. */
  private prepareSurvey(): CreateSurveyInput | null {
    const { title, category, description, endDate } = this.form.controls;
    endDate.updateValueAndValidity();
    if (!this.form.valid) return null;

    const questions = this.prepareQuestions();
    if (!category.value || !questions) return null;
    return {
      title: title.value.trim(),
      category: category.value,
      description: description.value?.trim() || null,
      endDate: endOfDay(endDate.value ?? '')?.toISOString() ?? null,
      questions,
    };
  }

  /** Collects at least one question in the order shown in the editor. */
  private prepareQuestions(): CreateSurveyInput['questions'] | null {
    const questions: CreateQuestionInput[] = [];
    for (const question of this.questions.getRawValue()) {
      const options = this.prepareOptions(question.options);
      if (!options) return null;
      questions.push({
        questionText: question.questionText.trim(),
        allowMultiple: question.allowMultiple,
        options,
      });
    }

    const [first, ...rest] = questions;
    return first ? [first, ...rest] : null;
  }

  /** Trims answer text and rejects questions with too few or too many options. */
  private prepareOptions(answers: string[]): CreateQuestionInput['options'] | null {
    const options = answers.map((text) => text.trim());
    return hasValidAnswerCount(options) ? options : null;
  }

  /** Appends a blank question without affecting earlier answers. */
  protected addQuestion(): void {
    this.questions.push(createQuestionGroup());
  }

  /** Resets the first question but allows later questions to be removed. */
  protected removeQuestion(index: number): void {
    if (index === 0) {
      const first = this.questions.at(0);
      const options = first.controls.options;
      while (options.length > MINIMUM_ANSWERS) {
        options.removeAt(-1);
      }
      first.reset();
    } else {
      this.questions.removeAt(index);
    }
  }

  /** Records a valid category as a user edit for form validation. */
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
