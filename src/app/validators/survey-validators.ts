import type { AbstractControl, ValidationErrors } from '@angular/forms';
import type { AnswerOptions } from '../models/answer-option';
import { surveyCategories } from '../models/survey-category';

export const minimumAnswers = 2;
export const maximumAnswers = 6;

export function requiredText(control: AbstractControl<string>): ValidationErrors | null {
  return control.value?.trim() ? null : { required: true };
}

export function validCategory(control: AbstractControl<string>): ValidationErrors | null {
  return Object.values(surveyCategories).some((category) => category === control.value)
    ? null
    : { invalidCategory: true };
}

export function hasValidAnswerCount(options: readonly string[]): options is AnswerOptions<string> {
  return options.length >= minimumAnswers && options.length <= maximumAnswers;
}

export function validAnswers(control: AbstractControl<string[]>): ValidationErrors | null {
  if (!hasValidAnswerCount(control.value)) return { answerCount: true };

  const texts = control.value.map((text) => text.trim().toLowerCase());
  const duplicates = texts.map(
    (text) => text !== '' && texts.indexOf(text) !== texts.lastIndexOf(text),
  );
  return duplicates.some(Boolean) ? { duplicates } : null;
}

export function endOfDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const date = new Date(`${value}T23:59:59.999`);
  if (date.getFullYear() < 1 || date.getDate() !== Number(value.slice(-2))) return null;
  return date;
}

export function validEndDate(control: AbstractControl<string | null>): ValidationErrors | null {
  if (control.value === null || control.value === '') return null;

  const date = endOfDay(control.value);
  if (!date) return { invalidDate: true };
  return date.getTime() < Date.now() ? { pastDate: true } : null;
}
