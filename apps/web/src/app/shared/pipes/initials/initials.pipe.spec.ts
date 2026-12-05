import { InitialsPipe } from './initials.pipe';

describe('InitialsPipe', () => {
  function setup() {
    return { pipe: new InitialsPipe() };
  }

  it('should derive initials from a full display name', () => {
    const { pipe } = setup();

    expect(pipe.transform('Tytus Bomba')).toBe('TB');
    expect(pipe.transform('Jan Maria Kowalski')).toBe('JK');
  });

  it('should derive initials from a single word or fallback email', () => {
    const { pipe } = setup();

    expect(pipe.transform('Tytus')).toBe('TY');
    expect(pipe.transform('', 'tytus@kajet.local')).toBe('TY');
  });

  it('should return empty string when both display name and fallback email are empty', () => {
    const { pipe } = setup();

    expect(pipe.transform('')).toBe('');
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
  });
});
