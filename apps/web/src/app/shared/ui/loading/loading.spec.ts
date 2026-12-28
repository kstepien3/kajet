import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ZenLoading } from './loading';

describe('ZenLoading', () => {
  @Component({
    imports: [ZenLoading],
    template:
      '<zen-loading label="Loading picks" [loading]="loading()"><ul class="pick-list"><li>Row</li></ul></zen-loading>',
  })
  class HostComponent {
    readonly loading = signal(false);
  }

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const loading = fixture.nativeElement.querySelector('zen-loading') as HTMLElement;

    return { fixture, loading };
  }

  it('should mark the host busy only while the loading input is true', async () => {
    const { fixture, loading } = await setup();
    expect(loading.getAttribute('aria-busy')).toBe('false');

    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();

    expect(loading.getAttribute('aria-busy')).toBe('true');
  });

  it('should keep the projected content mounted so the overlay preserves its size', async () => {
    const { fixture, loading } = await setup();

    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();

    expect(loading.querySelectorAll('li').length).toBe(1);
  });

  it('should render the overlay with the spinner icon and label only while loading', async () => {
    const { fixture, loading } = await setup();
    expect(loading.querySelector('.zen-loading-overlay')).toBeNull();

    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();

    const overlay = loading.querySelector('.zen-loading-overlay');
    expect(overlay).not.toBeNull();
    expect(overlay?.querySelector('zen-icon')).not.toBeNull();
    expect(overlay?.querySelector('.zen-loading-label')?.textContent).toContain('Loading picks');
  });
});

describe('ZenLoading without a label', () => {
  @Component({
    imports: [ZenLoading],
    template: '<zen-loading [loading]="true"><p>Content</p></zen-loading>',
  })
  class HostComponent {}

  it('should render the overlay without the label element', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const loading = fixture.nativeElement.querySelector('zen-loading') as HTMLElement;

    expect(loading.querySelector('.zen-loading-overlay .zen-loading-label')).toBeNull();
  });
});
