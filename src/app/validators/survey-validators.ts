import type { AbstractControl, ValidationErrors } from '@angular/forms';
import type { AnswerOptions } from '../models/answer-option';
import { SURVEY_CATEGORIES } from '../models/survey-category';

export const MINIMUM_ANSWERS = 2;
export const MAXIMUM_ANSWERS = 6;

/** Rejects empty or whitespace-only text in required fields. */
export function requiredText(control: AbstractControl<string>): ValidationErrors | null {
  return control.value?.trim() ? null : { required: true };
}

/** Accepts only categories available for new surveys. */
export function validCategory(control: AbstractControl<string>): ValidationErrors | null {
  return Object.values(SURVEY_CATEGORIES).some((category) => category === control.value)
    ? null
    : { invalidCategory: true };
}

/** Checks whether a question has between two and six options. */
export function hasValidAnswerCount(options: readonly string[]): options is AnswerOptions<string> {
  return options.length >= MINIMUM_ANSWERS && options.length <= MAXIMUM_ANSWERS;
}

/** Finds duplicate answers within a question, ignoring case and surrounding spaces. */
export function validAnswers(control: AbstractControl<string[]>): ValidationErrors | null {
  if (!hasValidAnswerCount(control.value)) return { answerCount: true };

  const texts = control.value.map((text) => text.trim().toLowerCase());
  const duplicates = texts.map(
    (text) => text !== '' && texts.indexOf(text) !== texts.lastIndexOf(text),
  );
  return duplicates.some(Boolean) ? { duplicates } : null;
}

/** Returns the last millisecond of a valid local calendar day or null. */
export function endOfDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const date = new Date(`${value}T23:59:59.999`);
  if (date.getFullYear() < 1 || date.getDate() !== Number(value.slice(-2))) return null;
  return date;
}

/** Allows an empty deadline or a valid date from today onward. */
export function validEndDate(control: AbstractControl<string | null>): ValidationErrors | null {
  if (control.value === null || control.value === '') return null;

  const date = endOfDay(control.value);
  if (!date) return { invalidDate: true };
  return date.getTime() < Date.now() ? { pastDate: true } : null;
}
