import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';

let nextDropdownId = 0;

@Component({
  selector: 'app-dropdown',
  templateUrl: './dropdown.html',
  styleUrl: './dropdown.scss',
  host: {
    '(document:click)': 'closeIfOutside($event.target)',
    '(document:focusin)': 'closeIfOutside($event.target)',
    '(keydown)': 'onKeydown($event)',
  },
})
export class Dropdown {
  readonly buttonText = input.required<string>();
  readonly isRequired = input(false);
  readonly options = input.required<readonly string[]>();
  readonly selectedValue = input<string | null>(null);
  readonly errorMessage = input<string | null>(null);
  readonly selectionChange = output<string>();
  readonly touched = output<void>();

  protected readonly menuId = `dropdown-list-${nextDropdownId++}`;
  protected readonly isOpen = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly items = viewChildren<ElementRef<HTMLButtonElement>>('item');

  protected toggle(): void {
    if (this.isOpen()) {
      this.close();
    } else {
      this.open();
    }
  }

  private open(startAtEnd = false): void {
    this.isOpen.set(true);
    afterNextRender(() => this.focusInitialOption(startAtEnd), { injector: this.injector });
  }

  private focusInitialOption(startAtEnd: boolean): void {
    const items = this.items();
    const selected = this.options().indexOf(this.selectedValue() ?? '');
    const fallback = startAtEnd ? items.length - 1 : 0;
    items[selected < 0 ? fallback : selected]?.nativeElement.focus();
  }

  protected select(value: string): void {
    this.close();
    if (value !== this.selectedValue()) {
      this.selectionChange.emit(value);
    }
  }

  protected closeIfOutside(target: EventTarget | null): void {
    if (this.isOpen() && target instanceof Node && !this.host.nativeElement.contains(target)) {
      this.close(false);
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (!this.isOpen()) {
      this.openWithArrowKey(event);
    } else if (event.key === 'Tab') {
      this.close(false);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    } else {
      this.moveFocus(event);
    }
  }

  private openWithArrowKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    this.open(event.key === 'ArrowUp');
  }

  private moveFocus(event: KeyboardEvent): void {
    const items = this.items();
    const index = items.findIndex((item) => item.nativeElement === event.target);
    const destinations: Record<string, number> = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    if (Object.hasOwn(destinations, event.key)) {
      event.preventDefault();
      items[destinations[event.key]].nativeElement.focus();
    }
  }

  private close(restoreFocus = true): void {
    this.isOpen.set(false);
    this.touched.emit();
    if (restoreFocus) this.trigger().nativeElement.focus();
  }
}
