import { screen } from '@testing-library/react-native';

import { renderKit } from '@/test/render';
import { ReducedMotionContext, ThemeProvider } from '@/theme';

import { Pulse } from './Pulse';
import { RollingNumber, rollDirection } from './RollingNumber';
import { SlidingIndicator } from './SlidingIndicator';

describe('rollDirection', () => {
  it('rolls up when a number grows and down when it shrinks', () => {
    expect(rollDirection('6', '7')).toBe('up');
    expect(rollDirection('7', '6')).toBe('down');
    expect(rollDirection('10', '9')).toBe('down');
  });

  it('rolls a score call up unless told otherwise', () => {
    expect(rollDirection('6-6-2', '7-6-2')).toBe('up');
    expect(rollDirection('7-6-2', '6-6-2')).toBe('up');
    expect(rollDirection('7-6-2', '6-6-2', 'down')).toBe('down');
  });
});

describe('RollingNumber', () => {
  const tree = (value: number | string, reduced = false, direction?: 'up' | 'down') => (
    <ThemeProvider>
      <ReducedMotionContext.Provider value={reduced}>
        <RollingNumber value={value} direction={direction} testID="n" />
      </ReducedMotionContext.Provider>
    </ThemeProvider>
  );

  it('speaks the whole value', async () => {
    await renderKit(<RollingNumber value={11} />);
    expect(screen.getByLabelText('11')).toBeTruthy();
  });

  it('rolls changed digits up on an increase', async () => {
    const view = await renderKit(<RollingNumber value={6} />);
    expect(screen.queryByTestId('roll-up')).toBeNull();
    await view.rerender(tree(7));
    expect(screen.getAllByTestId('roll-up')).toHaveLength(1);
    expect(screen.queryByTestId('roll-down')).toBeNull();
  });

  it('rolls down on a decrease (undo), only the digits that changed', async () => {
    const view = await renderKit(<RollingNumber value={10} />);
    await view.rerender(tree(9));
    // "10" -> "9": the units change and the tens leave; one cell remains and it rolls down.
    expect(screen.getAllByTestId('roll-down')).toHaveLength(1);
    await view.rerender(tree(19));
    expect(screen.getAllByTestId('roll-up')).toHaveLength(1);
  });

  it('honours a forced direction for score calls', async () => {
    const view = await renderKit(<RollingNumber value="7-6-2" />);
    await view.rerender(tree('6-6-2', false, 'down'));
    expect(screen.getAllByTestId('roll-down')).toHaveLength(1);
  });

  it('swaps instantly under reduced motion', async () => {
    const view = await renderKit(<RollingNumber value={6} />, { reduced: true });
    await view.rerender(tree(7, true));
    expect(screen.queryByTestId('roll-up')).toBeNull();
    expect(screen.getByLabelText('7')).toBeTruthy();
  });
});

describe('motion primitives', () => {
  it('renders the sliding indicator at the chosen slot', async () => {
    await renderKit(<SlidingIndicator index={2} count={4} testID="ind" />);
    const style = [screen.getByTestId('ind').props.style].flat(3);
    const transform = style.find((s: { transform?: unknown }) => s && s.transform)?.transform;
    expect(JSON.stringify(transform)).toContain('200%');
  });

  it('keeps the live dot still under reduced motion', async () => {
    await renderKit(<Pulse testID="dot" />, { reduced: true });
    const style = [screen.getByTestId('dot').props.style].flat(3).filter(Boolean);
    expect(JSON.stringify(style)).not.toContain('animationName');
  });
});
