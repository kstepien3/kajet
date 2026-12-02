import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenDialog } from './dialog';

describe('ZenDialog', () => {
  @Component({
    template: `
      <dialog description="Are you sure?" header="Sign out" size="sm" zen-dialog [(open)]="isOpen">
        <p class="dialog-body">Confirm sign out</p>
      </dialog>
    `,
    imports: [ZenDialog],
    changeDetection: ChangeDetectionStrategy.OnPush,
  })
  class HostComponent {
    readonly isOpen = signal(false);
  }

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;

    return { fixture, component: fixture.componentInstance, dialog };
  }

  it('should open and close via two-way open model and close button', async () => {
    const { fixture, component, dialog } = await setup();

    expect(dialog.open).toBe(false);

    component.isOpen.set(true);
    await fixture.whenStable();

    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-label')).toBe('Sign out');
    expect(dialog.querySelector('.dialog-body')?.textContent).toBe('Confirm sign out');

    const closeBtn = dialog.querySelector<HTMLButtonElement>('.zen-dialog-close');
    expect(closeBtn).not.toBeNull();
    closeBtn?.click();
    await fixture.whenStable();

    expect(component.isOpen()).toBe(false);
    expect(dialog.open).toBe(false);
  });
});
