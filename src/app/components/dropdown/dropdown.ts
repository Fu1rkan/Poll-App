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

  protected toggle(startAtEnd = false): void {
    if (this.isOpen()) {
      this.close();
      return;
    }

    this.isOpen.set(true);
    afterNextRender(
      () => {
        const items = this.items();
        const selected = this.options().indexOf(this.selectedValue() ?? '');
        const fallback = startAtEnd ? items.length - 1 : 0;
        items[selected < 0 ? fallback : selected]?.nativeElement.focus();
      },
      { injector: this.injector },
    );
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
    const { key } = event;
    if (!this.isOpen()) {
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        event.preventDefault();
        this.toggle(key === 'ArrowUp');
      }
      return;
    }

    if (key === 'Tab') {
      this.close(false);
      return;
    }
    if (key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }

    const items = this.items();
    const index = items.findIndex((item) => item.nativeElement === event.target);
    const destinations: Record<string, number> = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    if (Object.hasOwn(destinations, key)) {
      event.preventDefault();
      items[destinations[key]].nativeElement.focus();
    }
  }

  private close(restoreFocus = true): void {
    this.isOpen.set(false);
    this.touched.emit();
    if (restoreFocus) this.trigger().nativeElement.focus();
  }
}
