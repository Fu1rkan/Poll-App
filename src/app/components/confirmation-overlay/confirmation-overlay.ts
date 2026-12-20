import { AfterViewInit, Component, ElementRef, input, output, viewChild } from '@angular/core';

@Component({
  selector: 'app-confirmation-overlay',
  templateUrl: './confirmation-overlay.html',
  styleUrl: './confirmation-overlay.scss',
})
export class ConfirmationOverlay implements AfterViewInit {
  readonly message = input.required<string>();
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Shows the confirmation in a modal dialog that blocks interaction with the page. */
  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }
}
