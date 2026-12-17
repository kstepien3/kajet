import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { NavigationHistoryService } from './navigation-history.service';

@Component({ selector: 'app-nav-dummy', template: '' })
class NavDummyComponent {}

describe('NavigationHistoryService', () => {
  async function setup(options: { navigateFirst?: boolean } = {}) {
    await TestBed.configureTestingModule({
      imports: [NavDummyComponent],
      providers: [
        provideRouter([
          { path: 'a', component: NavDummyComponent },
          { path: 'b', component: NavDummyComponent },
        ]),
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    if (options.navigateFirst) await router.navigate(['/a']);
    const service = TestBed.inject(NavigationHistoryService);
    return { router, service };
  }

  it('should start without in-app history', async () => {
    const { service } = await setup();

    expect(service.hasInAppHistory).toBe(false);
  });

  it("should skip the router's initial navigation and count later ones", async () => {
    const { router, service } = await setup();

    // The first NavigationEnd stands in for the page-load navigation a direct visit performs.
    await router.navigate(['/a']);
    expect(service.hasInAppHistory).toBe(false);

    await router.navigate(['/b']);
    expect(service.hasInAppHistory).toBe(true);
  });

  it('should count every navigation when constructed after the first completed', async () => {
    const { router, service } = await setup({ navigateFirst: true });

    await router.navigate(['/b']);
    expect(service.hasInAppHistory).toBe(true);
  });
});
