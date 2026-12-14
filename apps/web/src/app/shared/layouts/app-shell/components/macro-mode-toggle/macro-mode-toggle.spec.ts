import { TestBed } from '@angular/core/testing';

import { MacroModeToggle } from './macro-mode-toggle';

describe('MacroModeToggle', () => {
  async function setup(
    props: {
      isMacroMode?: boolean;
      isUpdatingMode?: boolean;
      caption?: string | null;
      compact?: boolean;
      testId?: string;
    } = {}
  ) {
    await TestBed.configureTestingModule({
      imports: [MacroModeToggle],
    }).compileComponents();

    const fixture = TestBed.createComponent(MacroModeToggle);
    fixture.componentRef.setInput('isMacroMode', props.isMacroMode ?? false);
    fixture.componentRef.setInput('isUpdatingMode', props.isUpdatingMode ?? false);
    fixture.componentRef.setInput('caption', props.caption ?? null);
    fixture.componentRef.setInput('compact', props.compact ?? false);
    fixture.componentRef.setInput('testId', props.testId ?? 'macro-mode-toggle');
    await fixture.whenStable();

    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function switchButton(el: HTMLElement): HTMLButtonElement | null {
    return el.querySelector<HTMLButtonElement>('button[role="switch"]');
  }

  it('should render the switch inside a labelled container carrying the test id', async () => {
    const { el } = await setup({ testId: 'desktop-macro-mode-toggle' });

    const container = el.querySelector('[data-testid="desktop-macro-mode-toggle"]');
    expect(container?.tagName).toBe('LABEL');
    expect(container?.querySelector('button[role="switch"]')).not.toBeNull();
  });

  it('should associate the label with the switch button', async () => {
    const { el } = await setup();

    const label = el.querySelector('label');
    const button = switchButton(el);
    expect(button?.id).toBeTruthy();
    expect(label?.getAttribute('for')).toBe(button?.id);
  });

  it('should emit toggleMode when the switch is clicked', async () => {
    const { fixture, el } = await setup();
    const emitted: number[] = [];
    fixture.componentInstance.toggleMode.subscribe(() => emitted.push(1));

    switchButton(el)?.click();
    await fixture.whenStable();

    expect(emitted).toHaveLength(1);
  });

  it('should disable the switch while the mode is updating', async () => {
    const { el } = await setup({ isUpdatingMode: true });

    expect(switchButton(el)?.disabled).toBe(true);
  });

  it('should not render a caption when none is provided', async () => {
    const { el } = await setup();

    expect(el.querySelector('.mode-toggle-caption')).toBeNull();
  });

  it('should render the caption when provided', async () => {
    const { el } = await setup({ caption: 'Hides calories and macros' });

    expect(el.querySelector('.mode-toggle-caption')?.textContent).toBe('Hides calories and macros');
  });

  it('should not apply the compact class by default', async () => {
    const { el } = await setup();

    expect(el.querySelector('.mode-toggle')?.classList.contains('is-compact')).toBe(false);
  });

  it('should apply the compact class when compact is set', async () => {
    const { el } = await setup({ compact: true });

    expect(el.querySelector('.mode-toggle')?.classList.contains('is-compact')).toBe(true);
  });

  it('should not mark the flame icon active in simple mode', async () => {
    const { el } = await setup();

    expect(el.querySelector('.mode-flame-icon')?.classList.contains('is-active')).toBe(false);
  });

  it('should mark the flame icon active in macro mode', async () => {
    const { el } = await setup({ isMacroMode: true });

    expect(el.querySelector('.mode-flame-icon')?.classList.contains('is-active')).toBe(true);
  });
});
