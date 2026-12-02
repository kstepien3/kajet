import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { provideTestTranslations } from '@/core';

import { App } from './app';

describe('App', () => {
  async function setup() {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideZonelessChangeDetection(), provideRouter([]), provideTestTranslations()],
    }).compileComponents();

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    return { fixture, compiled };
  }

  it('should render router outlet and global toast container', async () => {
    const { compiled } = await setup();

    expect(compiled.querySelector('router-outlet')).not.toBeNull();
    expect(compiled.querySelector('zen-toast')).not.toBeNull();
  });
});
