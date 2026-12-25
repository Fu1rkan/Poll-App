import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Dropdown } from './dropdown';

describe('Dropdown', () => {
  let fixture: ComponentFixture<Dropdown>;
  let host: HTMLElement;
  let trigger: HTMLButtonElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(Dropdown);
    fixture.componentRef.setInput('buttonText', 'Choose category');
    fixture.componentRef.setInput('options', ['Team activities', 'Gaming', 'Health']);
    fixture.detectChanges();
    host = fixture.nativeElement;
    trigger = host.querySelector('button')!;
  });

  function items(): NodeListOf<HTMLButtonElement> {
    return host.querySelectorAll<HTMLButtonElement>('[role="option"]');
  }

  function click(button: HTMLButtonElement): void {
    button.click();
    fixture.detectChanges();
  }

  function press(key: string): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    document.activeElement?.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  }

  it('toggles the associated listbox by click', () => {
    expect(trigger.textContent?.trim()).toBe('Choose category');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    click(trigger);
    const menu = host.querySelector('[role="listbox"]');
    expect(trigger.getAttribute('aria-controls')).toBe(menu?.id);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(items()).toHaveLength(3);
    click(trigger);
    expect(host.querySelector('[role="listbox"]')).toBeNull();
  });

  it('focuses the current selection and emits only a changed value', () => {
    const changes: string[] = [];
    fixture.componentInstance.selectionChange.subscribe((value) => changes.push(value));
    fixture.componentRef.setInput('selectedValue', 'Gaming');
    fixture.detectChanges();
    expect(trigger.textContent?.trim()).toBe('Choose category');
    const selection = host.querySelector('.selected-value');
    expect(selection?.textContent?.trim()).toBe('Gaming');
    expect(trigger.getAttribute('aria-describedby')).toBe(selection?.id);

    click(trigger);
    expect(items()[1].getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(items()[1]);
    click(items()[1]);
    expect(changes).toEqual([]);
    click(trigger);
    click(items()[2]);
    expect(changes).toEqual(['Health']);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on an outside click', () => {
    click(trigger);
    document.body.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('navigates with arrows, Home and End and restores focus on Escape', () => {
    trigger.focus();
    press('ArrowDown');
    expect(document.activeElement).toBe(items()[0]);
    press('ArrowDown');
    expect(document.activeElement).toBe(items()[1]);
    press('Home');
    expect(document.activeElement).toBe(items()[0]);
    press('ArrowUp');
    expect(document.activeElement).toBe(items()[2]);
    press('ArrowDown');
    expect(document.activeElement).toBe(items()[0]);
    press('End');
    expect(document.activeElement).toBe(items()[2]);
    press('Escape');
    expect(items()).toHaveLength(0);
    expect(document.activeElement).toBe(trigger);
  });

  it('closes without blocking the default Tab action', () => {
    trigger.focus();
    press('ArrowUp');
    expect(document.activeElement).toBe(items()[2]);
    expect(press('Tab').defaultPrevented).toBe(false);
    expect(items()).toHaveLength(0);
  });

  it('disables the trigger when no options are available', () => {
    fixture.componentRef.setInput('options', []);
    fixture.detectChanges();
    expect(trigger.disabled).toBe(true);
    click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
