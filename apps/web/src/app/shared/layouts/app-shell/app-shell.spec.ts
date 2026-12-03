import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BookOpenIcon, CalendarDaysIcon, PlusIcon, ShoppingBasketIcon, UserRoundIcon } from '@ui/icon/icons';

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
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
      <zen-app-shell
        displayName="Maria Nowak"
        householdName="Maria Nowak's Kitchen"
        initials="MN"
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
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();

    return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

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
});
