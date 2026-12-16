import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BookOpenIcon, CalendarDaysIcon, PlusIcon, ShoppingBasketIcon, UserRoundIcon } from '@ui/icon/icons';

import { CookingSessionStore } from '@/features/cooking';
import { COOKING_SESSION_STORAGE_KEY, serializeCookingSession } from '@/features/cooking/cooking-session.record';
import { storedSession } from '@/features/cooking/testing/cooking-session.fixture';
import { createMockCookingRecipe, MOCK_COOKING_RECIPE_ID } from '@/features/cooking/testing/mock-cooking-recipe';

import { AppShell, type ShellNavItem } from './app-shell';

describe('AppShell', () => {
  const desktopItems: readonly ShellNavItem[] = [
    {
      key: 'meal-plan',
      path: '/meal-plan',
      labelKey: 'NAV.MEAL_PLAN',
      shortLabelKey: 'NAV.PLAN_SHORT',
      icon: CalendarDaysIcon,
    },
    {
      key: 'recipes',
      path: '/recipes',
      labelKey: 'NAV.RECIPES',
      shortLabelKey: 'NAV.RECIPES_SHORT',
      icon: BookOpenIcon,
    },
    {
      key: 'shopping-list',
      path: '/shopping-list',
      labelKey: 'NAV.SHOPPING_LIST',
      shortLabelKey: 'NAV.SHOPPING_SHORT',
      icon: ShoppingBasketIcon,
    },
    {
      key: 'profile',
      path: '/profile',
      labelKey: 'NAV.PROFILE',
      shortLabelKey: 'NAV.PROFILE_SHORT',
      icon: UserRoundIcon,
    },
  ];

  const mobileItems: readonly ShellNavItem[] = [
    desktopItems[0],
    desktopItems[1],
    {
      key: 'add-recipe',
      labelKey: 'NAV.ADD_RECIPE',
      shortLabelKey: 'NAV.ADD_SHORT',
      icon: PlusIcon,
      isPrimaryAction: true,
    },
    desktopItems[2],
    desktopItems[3],
  ];

  @Component({
    imports: [AppShell],
    template: `
      <zen-app-shell
        displayName="Maria Nowak"
        householdName="Household"
        profilePath="/profile"
        [desktopNavItems]="desktopItems"
        [isMacroMode]="isMacroMode()"
        [mobileNavItems]="mobileItems"
        (addRecipe)="addCount = addCount + 1"
        (toggleMode)="toggleCount = toggleCount + 1"
      />
    `,
  })
  class HostComponent {
    readonly desktopItems = desktopItems;
    readonly mobileItems = mobileItems;
    readonly isMacroMode = signal(false);
    addCount = 0;
    toggleCount = 0;
  }

  async function setup() {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();

    return {
      fixture,
      component: fixture.componentInstance,
      el: fixture.nativeElement as HTMLElement,
      httpTesting: TestBed.inject(HttpTestingController),
    };
  }

  afterEach(() => {
    window.localStorage.removeItem(COOKING_SESSION_STORAGE_KEY);
  });

  it('should render desktop sidebar and mobile 5-slot bottom navigation with explicit labels and icons', async () => {
    const { el } = await setup();

    const sidebar = el.querySelector<HTMLElement>('[data-testid="app-shell-sidebar"]');
    const bottomNav = el.querySelector<HTMLElement>('[data-testid="app-shell-mobile-bottom-nav"]');

    expect(sidebar).not.toBeNull();
    expect(bottomNav).not.toBeNull();
    expect(sidebar?.querySelectorAll('.sidebar-nav a').length).toBe(4);
    expect(bottomNav?.querySelectorAll('a, button').length).toBe(5);
    expect(bottomNav?.querySelectorAll('zen-icon').length).toBe(5);

    const sidebarNavChildren = Array.from(sidebar?.querySelector('.sidebar-nav')?.children ?? []);
    const addWrapIndex = sidebarNavChildren.findIndex(node => node.classList.contains('sidebar-add-wrap'));
    expect(addWrapIndex).toBe(4);

    const desktopLogo = sidebar?.querySelector('[data-testid="kajet-notebook-leaf-logo"]');
    const mobileLogo = el.querySelector(
      '[data-testid="app-shell-mobile-topbar"] [data-testid="kajet-notebook-leaf-logo"]'
    );
    expect(desktopLogo?.getAttribute('width')).toBe('44');
    expect(mobileLogo?.getAttribute('width')).toBe('36');
    expect(sidebar?.textContent).toContain('Kitchen notebook & planner');
    const sidebarHeaderText = sidebar?.querySelector('.sidebar-header')?.textContent ?? '';
    expect(sidebarHeaderText).not.toContain('Simple Mode');
    expect(sidebarHeaderText).not.toContain('Macro Mode');
  });

  it('should emit addRecipe when desktop CTA or mobile add button is clicked', async () => {
    const { fixture, component, el } = await setup();

    el.querySelector<HTMLButtonElement>('[data-testid="app-shell-add-recipe"]')?.click();
    el.querySelector<HTMLButtonElement>('[data-testid="mobile-nav-add-recipe"]')?.click();
    await fixture.whenStable();

    expect(component.addCount).toBe(2);
  });

  it('should emit toggleMode when the shell Macro Mode switch is clicked', async () => {
    const { fixture, component, el } = await setup();

    const macroSwitch = el.querySelector<HTMLButtonElement>(
      '[data-testid="desktop-macro-mode-toggle"] button[role="switch"]'
    );
    expect(macroSwitch?.getAttribute('aria-checked')).toBe('false');

    macroSwitch?.click();
    await fixture.whenStable();

    expect(component.toggleCount).toBe(1);
    component.isMacroMode.set(true);
    await fixture.whenStable();
    expect(macroSwitch?.getAttribute('aria-checked')).toBe('true');
  });

  it('should dock the active cooking banner between the content and the bottom navigation', async () => {
    window.localStorage.setItem(COOKING_SESSION_STORAGE_KEY, serializeCookingSession(storedSession()));

    const { fixture, el, httpTesting } = await setup();
    const store = TestBed.inject(CookingSessionStore);
    store.hydratePersistedSession();
    httpTesting.expectOne(`/api/recipes/${MOCK_COOKING_RECIPE_ID}`).flush(createMockCookingRecipe());
    await fixture.whenStable();

    const columnChildren = Array.from(el.querySelector('.shell-main-column')?.children ?? []);
    const mainIndex = columnChildren.findIndex(node => node.tagName === 'MAIN');
    const slotIndex = columnChildren.findIndex(node => node.classList.contains('shell-dock-slot'));
    const bottomNavIndex = columnChildren.findIndex(node => node.tagName === 'ZEN-APP-SHELL-BOTTOM-NAV');
    expect(mainIndex).toBeGreaterThanOrEqual(0);
    expect(slotIndex).toBe(mainIndex + 1);
    expect(bottomNavIndex).toBe(slotIndex + 1);

    // The banner renders inside the slot while a session is active.
    expect(columnChildren[slotIndex]?.querySelector('[data-testid="cooking-banner"]')).not.toBeNull();
    httpTesting.verify();
  });

  it('should keep the docking slot empty when no cooking session is active', async () => {
    const { el } = await setup();

    const slot = el.querySelector('[data-testid="app-shell-dock-slot"]');
    expect(slot).not.toBeNull();
    expect(slot?.querySelector('[data-testid="cooking-banner"]')).toBeNull();
  });
});
