import { AfterViewInit, Component, ElementRef, output, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { surveyCategories, type SurveyCategory } from '../../models/survey-category';
import { Dropdown } from '../dropdown/dropdown';

@Component({
  imports: [Dropdown, ReactiveFormsModule],
  selector: 'app-create-survey-dialog',
  styleUrl: './create-survey-dialog.scss',
  templateUrl: './create-survey-dialog.html',
})
export class CreateSurveyDialog implements AfterViewInit {
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly categories = Object.values(surveyCategories);
  readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: Validators.required }),
    category: new FormControl<SurveyCategory | ''>('', {
      nonNullable: true,
      validators: Validators.required,
    }),
    endDate: new FormControl<string | null>(null),
    description: new FormControl<string | null>(null),
  });

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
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
