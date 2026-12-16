import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { CreateSurveyInput } from '../../models/create-survey-input';
import { surveyCategories } from '../../models/survey-category';
import { CreateSurveyDialog } from './create-survey-dialog';

describe('CreateSurveyDialog', () => {
  let fixture: ComponentFixture<CreateSurveyDialog>;
  let host: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(CreateSurveyDialog);
    host = fixture.nativeElement;
    host.querySelector('dialog')!.showModal = vi.fn();
    fixture.detectChanges();
  });

  function fill(name: string, value: string) {
    const field = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      `[formControlName="${name}"]`,
    )!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('requires a title and one of the six survey categories', () => {
    const { form } = fixture.componentInstance;
    expect(form.controls.title.hasError('required')).toBe(true);
    expect(form.controls.category.hasError('required')).toBe(true);
    fill('title', 'Choose our next workshop');
    expect(form.valid).toBe(false);

    host.querySelector<HTMLButtonElement>('app-dropdown button')!.click();
    fixture.detectChanges();
    const options = host.querySelectorAll<HTMLButtonElement>('[role="option"]');
    expect(Array.from(options, (option) => option.textContent.trim())).toEqual(
      Object.values(surveyCategories),
    );
    options[0].click();
    fixture.detectChanges();

    const details: Omit<CreateSurveyInput, 'questions'> = form.getRawValue();
    expect(details).toEqual({
      title: 'Choose our next workshop',
      category: surveyCategories.team,
      endDate: null,
      description: null,
    });
    expect(form.valid).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('.primary-button')?.disabled).toBe(true);
  });

  it('clears only the field next to each delete icon', () => {
    const { form } = fixture.componentInstance;
    fill('title', 'Team day');
    fill('endDate', '2027-01-21');
    fill('description', 'Pick a time to meet.');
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
