import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Text as RNText } from 'react-native';

import { renderKit } from '@/test/render';

import { OtpInput, codeFrom } from './Field';
import { Rail, railIndex } from './Rail';
import { Seg } from './Seg';
import { Select } from './Select';
import { Sheet } from './Sheet';
import { SlideToConfirm } from './SlideToConfirm';

describe('Seg', () => {
  function Demo({ onChange }: { onChange: (v: string) => void }) {
    const [value, setValue] = useState<'live' | 'upcoming'>('live');
    return (
      <Seg
        accessibilityLabel="Show matches"
        value={value}
        onChange={(v) => {
          setValue(v);
          onChange(v);
        }}
        options={[
          { value: 'live', label: 'Live (3)' },
          { value: 'upcoming', label: 'Upcoming (4)' },
        ]}
        testID="seg"
      />
    );
  }

  it('is a radio group; choosing a segment checks it and moves the thumb', async () => {
    const onChange = jest.fn();
    await renderKit(<Demo onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'Live (3)' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Upcoming (4)' }));
    expect(onChange).toHaveBeenCalledWith('upcoming');
    expect(screen.getByRole('radio', { name: 'Upcoming (4)' })).toBeChecked();
    expect(JSON.stringify(screen.getByTestId('seg-thumb').props.style)).toContain('100%');
  });

  it('does nothing when the chosen segment is pressed again', async () => {
    const onChange = jest.fn();
    await renderKit(<Demo onChange={onChange} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Live (3)' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('OtpInput', () => {
  function Demo({ digits, onComplete }: { digits: 4 | 6; onComplete: (c: string) => void }) {
    const [code, setCode] = useState('');
    return <OtpInput label="Code" digits={digits} value={code} onChange={setCode} onComplete={onComplete} testID="otp" />;
  }

  it('is one input the phone can fill: one-time-code, numeric', async () => {
    await renderKit(<Demo digits={6} onComplete={() => {}} />);
    const input = screen.getByTestId('otp-input');
    expect(input.props.autoComplete).toBe('one-time-code');
    expect(input.props.textContentType).toBe('oneTimeCode');
    expect(input.props.maxLength).toBe(6);
    expect(input.props.accessibilityLabel).toBe('Code, 6-digit code');
  });

  it('takes a pasted code, keeps digits only and completes once full', async () => {
    const onComplete = jest.fn();
    await renderKit(<Demo digits={6} onComplete={onComplete} />);
    await fireEvent.changeText(screen.getByTestId('otp-input'), ' 48-21 97 ');
    expect(onComplete).toHaveBeenCalledWith('482197');
    for (const d of ['4', '8', '2', '1', '9', '7']) expect(screen.getAllByText(d).length).toBeGreaterThan(0);
  });

  it('cuts a long paste to the PIN length and does not complete early', async () => {
    const onComplete = jest.fn();
    await renderKit(<Demo digits={4} onComplete={onComplete} />);
    await fireEvent.changeText(screen.getByTestId('otp-input'), '12');
    expect(onComplete).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('otp-input'), '987654');
    expect(onComplete).toHaveBeenCalledWith('9876');
    expect(screen.getByTestId('otp-input').props.value).toBe('9876');
  });

  it('finds the code in a pasted message', () => {
    expect(codeFrom('Your FLEXON code is 482913', 6)).toBe('482913');
    expect(codeFrom('482913 is your code. It ends in 10 minutes', 6)).toBe('482913');
    expect(codeFrom('48-21 97', 6)).toBe('482197');
    expect(codeFrom('abc', 6)).toBe('');
    expect(codeFrom('PIN 2580 for Court 1', 4)).toBe('2580');
  });

  describe('with browser features', () => {
    const g = globalThis as unknown as { navigator: Record<string, unknown>; OTPCredential?: unknown };
    const saved = { clipboard: g.navigator.clipboard, credentials: g.navigator.credentials };
    afterEach(() => {
      g.navigator.clipboard = saved.clipboard;
      g.navigator.credentials = saved.credentials;
      delete g.OTPCredential;
    });

    it('has no Paste control and asks for no WebOTP where the browser has neither', async () => {
      await renderKit(<Demo digits={6} onComplete={() => {}} />);
      expect(screen.queryByTestId('otp-paste')).toBeNull();
    });

    it('fills from the clipboard with the Paste control', async () => {
      g.navigator.clipboard = { readText: jest.fn(async () => 'Your FLEXON code is 482913') };
      const onComplete = jest.fn();
      await renderKit(<Demo digits={6} onComplete={onComplete} />);
      await fireEvent.press(screen.getByRole('button', { name: 'Paste from the clipboard into Code' }));
      expect(onComplete).toHaveBeenCalledWith('482913');
      expect(screen.getByTestId('otp-input').props.value).toBe('482913');
    });

    it('fills from WebOTP, and stops asking when it goes', async () => {
      let signal: AbortSignal | null = null;
      const get = jest.fn(async (options: { otp: { transport: string[] }; signal: AbortSignal }) => {
        signal = options.signal;
        return { code: '482913' };
      });
      g.OTPCredential = function OTPCredential() {};
      g.navigator.credentials = { get };
      const onComplete = jest.fn();
      const view = await renderKit(<Demo digits={6} onComplete={onComplete} />);
      await screen.findByDisplayValue('482913');
      expect(get).toHaveBeenCalledWith(expect.objectContaining({ otp: { transport: ['sms'] } }));
      expect(onComplete).toHaveBeenCalledWith('482913');
      await view.unmount();
      expect((signal as AbortSignal | null)?.aborted).toBe(true);
    });

    it('does not ask WebOTP for a 4-digit PIN', async () => {
      const get = jest.fn(async () => null);
      g.OTPCredential = function OTPCredential() {};
      g.navigator.credentials = { get };
      await renderKit(<Demo digits={4} onComplete={() => {}} />);
      expect(get).not.toHaveBeenCalled();
    });
  });

  it('announces an error', async () => {
    await renderKit(<OtpInput label="Code" value="1234" onChange={() => {}} error="That code is not right." />);
    expect(screen.getByRole('alert')).toHaveTextContent('That code is not right.');
  });
});

describe('Rail', () => {
  const items = ['a', 'b', 'c', 'd'];
  const rail = (data: string[]) => (
    <Rail title="Tournaments" data={data} keyExtractor={(x) => x} itemWidth={272} renderItem={(x) => <RNText>{x}</RNText>} testID="rail" />
  );

  it('works out the card at the start from the scroll offset', () => {
    expect(railIndex(0, 282, 4, false)).toBe(0);
    expect(railIndex(282, 282, 4, false)).toBe(1);
    expect(railIndex(400, 282, 4, false)).toBe(1);
    expect(railIndex(500, 282, 4, true)).toBe(3);
  });

  it('moves the position dot as it scrolls and snaps card by card', async () => {
    await renderKit(rail(items));
    expect(screen.getByTestId('rail-dot-0-on')).toBeTruthy();
    const list = screen.getByTestId('rail-list');
    expect(list.props.snapToInterval).toBe(282);
    await fireEvent.scroll(list, {
      nativeEvent: { contentOffset: { x: 282, y: 0 }, contentSize: { width: 1200, height: 300 }, layoutMeasurement: { width: 390, height: 300 } },
    });
    expect(screen.getByTestId('rail-dot-1-on')).toBeTruthy();
    await fireEvent.scroll(list, {
      nativeEvent: { contentOffset: { x: 810, y: 0 }, contentSize: { width: 1200, height: 300 }, layoutMeasurement: { width: 390, height: 300 } },
    });
    expect(screen.getByTestId('rail-dot-3-on')).toBeTruthy();
  });

  it('hides the dots when one card fits', async () => {
    await renderKit(rail(['a']));
    expect(screen.queryByTestId('rail-dot-0-on')).toBeNull();
  });
});

describe('SlideToConfirm', () => {
  function Demo({ onConfirm }: { onConfirm: () => void }) {
    const [locked, setLocked] = useState(false);
    return (
      <SlideToConfirm
        label="Slide to confirm result"
        lockedLabel="Result locked"
        locked={locked}
        onConfirm={() => {
          setLocked(true);
          onConfirm();
        }}
        testID="slide"
      />
    );
  }
  const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 60 } } };

  it('springs back when released early', async () => {
    const onConfirm = jest.fn();
    await renderKit(<Demo onConfirm={onConfirm} />);
    await fireEvent(screen.getByTestId('slide'), 'layout', layout);
    const knob = screen.getByTestId('slide-knob');
    await fireEvent(knob, 'responderGrant', { nativeEvent: { pageX: 10 } });
    await fireEvent(knob, 'responderMove', { nativeEvent: { pageX: 130 } });
    expect(screen.getByTestId('slide-knob').props['aria-valuenow']).toBe(50);
    await fireEvent(screen.getByTestId('slide-knob'), 'responderRelease', { nativeEvent: { pageX: 130 } });
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByTestId('slide-knob').props['aria-valuenow']).toBe(0);
  });

  it('confirms when dragged to the end, then shows the locked state', async () => {
    const onConfirm = jest.fn();
    await renderKit(<Demo onConfirm={onConfirm} />);
    await fireEvent(screen.getByTestId('slide'), 'layout', layout);
    const knob = screen.getByTestId('slide-knob');
    await fireEvent(knob, 'responderGrant', { nativeEvent: { pageX: 0 } });
    await fireEvent(knob, 'responderMove', { nativeEvent: { pageX: 400 } });
    await fireEvent(screen.getByTestId('slide-knob'), 'responderRelease', { nativeEvent: { pageX: 400 } });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Result locked')).toBeTruthy();
  });

  it('confirms from the accessibility activate action', async () => {
    const onConfirm = jest.fn();
    await renderKit(<Demo onConfirm={onConfirm} />);
    await fireEvent(screen.getByRole('slider', { name: 'Slide to confirm result' }), 'accessibilityAction', {
      nativeEvent: { actionName: 'activate' },
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('steps with the keyboard: three presses of Enter confirm', async () => {
    const onConfirm = jest.fn();
    await renderKit(<Demo onConfirm={onConfirm} />);
    const press = async () =>
      fireEvent(screen.getByTestId('slide-knob'), 'keyDown', { nativeEvent: { key: 'Enter' }, preventDefault: () => {} });
    await press();
    await press();
    expect(onConfirm).not.toHaveBeenCalled();
    await press();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('ignores input when disabled', async () => {
    const onConfirm = jest.fn();
    await renderKit(<SlideToConfirm label="Slide to confirm result" onConfirm={onConfirm} disabled testID="off" />);
    await fireEvent(screen.getByTestId('off-knob'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('Sheet', () => {
  it('shows its title and content as a dialog when visible', async () => {
    await renderKit(
      <Sheet visible onClose={() => {}} title="Move match">
        <RNText>Both teams are told.</RNText>
      </Sheet>,
    );
    expect(screen.getByText('Move match')).toBeTruthy();
    expect(screen.getByText('Both teams are told.')).toBeTruthy();
  });

  it('closes from the close button and from the backdrop', async () => {
    const onClose = jest.fn();
    await renderKit(
      <Sheet visible onClose={onClose} title="Move match" testID="sheet">
        <RNText>Body</RNText>
      </Sheet>,
    );
    await fireEvent.press(screen.getByTestId('sheet-close'));
    await fireEvent.press(screen.getByTestId('sheet-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders nothing when hidden', async () => {
    await renderKit(
      <Sheet visible={false} onClose={() => {}} title="Move match">
        <RNText>Body</RNText>
      </Sheet>,
    );
    expect(screen.queryByText('Move match')).toBeNull();
  });

  it('Select opens a sheet of choices and closes on a pick', async () => {
    function Demo() {
      const [v, setV] = useState<'builds' | 'events' | null>(null);
      return (
        <Select
          label="About"
          value={v}
          onChange={setV}
          options={[
            { value: 'builds', label: 'Builds' },
            { value: 'events', label: 'Events' },
          ]}
          testID="sel"
        />
      );
    }
    await renderKit(<Demo />);
    await fireEvent.press(screen.getByRole('button', { name: 'About: Choose one' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Events' }));
    expect(screen.getByRole('button', { name: 'About: Events' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: 'Events' })).toBeNull();
  });
});
