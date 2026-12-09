import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { matchCopy } from '@/copy/play-match';
import { fonts, useTheme } from '@/theme';
import { Button, Text, useHydrated, type ButtonVariant } from '@/ui';

import { canShareNatively, share, type SharePayload } from './share';

/**
 * Share with the system share sheet and a card made on the device; "Copy link" where there is no share
 * sheet (NEW-026). The outcome is announced under the control.
 */
export function ShareButton({ payload, variant = 'secondary', fullWidth = false, testID }: { payload: () => SharePayload; variant?: ButtonVariant; fullWidth?: boolean; testID?: string }) {
  const hydrated = useHydrated();
  const { colors } = useTheme();
  // Known only in the browser: the static page shows Share, then "Copy link" where there is no share sheet.
  const native = !hydrated || canShareNatively();
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!note) return undefined;
    const t = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(t);
  }, [note]);

  const onPress = async () => {
    setBusy(true);
    const outcome = await share(payload(), { bg: colors.court, ink: colors['on-court'], accent: colors.ball, muted: colors['court-line'] }, { display: fonts.displayBlack, text: fonts.textBold });
    setBusy(false);
    if (outcome === 'copied') setNote(matchCopy.linkCopied);
    if (outcome === 'failed') setNote(matchCopy.copyFailed);
  };

  return (
    <View>
      <Button label={native ? matchCopy.share : matchCopy.copyLink} icon="arrow" variant={variant} size="sm" fullWidth={fullWidth} loading={busy} onPress={() => void onPress()} testID={testID} />
      {note ? (
        <Text role="status" aria-live="polite" variant="meta" tone="inherit" className="mt-1.5" testID={testID ? `${testID}-note` : undefined}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}
