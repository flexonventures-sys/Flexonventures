/**
 * NEW-003: the printable court QR: the court number and the code that opens that court's referee login.
 * No PIN, no frame. Print opens the browser's print dialogue.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { orgOps } from '@/copy/organiser-ops';
import { Ball, Button, QrCode, Text, useHydrated } from '@/ui';

import { refereeUrl } from './CourtsScreen';

export function CourtQrPrintScreen() {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ court?: string }>();
  const court = hydrated ? Number(params.court) : NaN;
  const valid = Number.isInteger(court) && court >= 1 && court <= 99;
  const [printing, setPrinting] = useState(false);
  // The controls leave the page while the print dialogue is open, so the sheet holds only the court and the code.
  const print = () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    setPrinting(true);
    setTimeout(() => {
      window.print();
      setPrinting(false);
    }, 60);
  };
  return (
    <View testID="qr-print" className="flex-1 items-center bg-paper px-6 py-10">
      <Head>
        <title>{valid ? orgOps.courts.printTitle(court) : orgOps.courts.qr}</title>
      </Head>
      {valid ? (
        <View className="items-center gap-6">
          <View className="flex-row items-center gap-2">
            <Ball size={26} />
            <Text variant="label-strong" tone="ink">
              {orgOps.courts.printNote}
            </Text>
          </View>
          <Text variant="hero" tone="ink" heading={1} className="text-[96px] leading-[96px]" testID="qr-print-court">
            {orgOps.courts.printTitle(court)}
          </Text>
          <QrCode value={refereeUrl(court)} accessibilityLabel={orgOps.courts.qrLabel(court)} size={320} testID="qr-print-code" />
          <Text variant="body-lg" tone="ink" className="max-w-[32ch] text-center">
            {orgOps.courts.printLead}
          </Text>
          {printing ? null : (
            <View className="flex-row gap-3" testID="qr-print-controls">
              <Button label={orgOps.courts.printNow} variant="slab" onPress={print} testID="qr-print-now" />
              <Button label={orgOps.setup.back} variant="slab" onPress={() => router.navigate('/organiser/setup/courts')} />
            </View>
          )}
        </View>
      ) : hydrated ? (
        // Opened without a court (an old or typed link): say how to get one instead of a blank page.
        <View className="items-center gap-4" testID="qr-print-pick">
          <Text variant="body-lg" tone="ink" className="max-w-[32ch] text-center">
            {orgOps.courts.printPick}
          </Text>
          <Button label={orgOps.setup.back} variant="slab" onPress={() => router.navigate('/organiser/setup/courts')} testID="qr-print-back" />
        </View>
      ) : null}
    </View>
  );
}
