import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ConfirmationOverlay } from './confirmation-overlay';

describe('ConfirmationOverlay', () => {
  it('opens with the supplied message and reports the native dialog closing', () => {
    const fixture = TestBed.createComponent(ConfirmationOverlay);
    const host: HTMLElement = fixture.nativeElement;
    const dialog = host.querySelector('dialog')!;
    dialog.showModal = vi.fn();
    dialog.close = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentRef.setInput('message', 'Your changes are saved.');
    fixture.detectChanges();

    expect(dialog.showModal).toHaveBeenCalledTimes(1);
    expect(dialog.getAttribute('aria-label')).toBe('Your changes are saved.');
    expect(dialog.querySelector('h2')?.textContent).toBe('Your changes are saved.');
    dialog.querySelector<HTMLButtonElement>('[aria-label="Close"]')!.click();
    expect(dialog.close).toHaveBeenCalledTimes(1);
    expect(closed).not.toHaveBeenCalled();
    dialog.dispatchEvent(new Event('close'));
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
