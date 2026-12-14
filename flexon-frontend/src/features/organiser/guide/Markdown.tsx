/** Production: IV-AI's replies drawn from their Markdown: headings, bullets (and numbered lines), bold. */
import { Fragment } from 'react';
import { View } from 'react-native';

import { Text } from '@/ui';

type Block = { kind: 'h' | 'p' | 'li' | 'ol'; text: string; n?: string };

export function blocksOf(markdown: string): Block[] {
  const out: Block[] = [];
  for (const raw of markdown.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const h = line.match(/^#{1,6}\s+(.*)$/);
    const li = line.match(/^\s*[-*•]\s+(.*)$/);
    const ol = line.match(/^\s*(\d{1,2})[.)]\s+(.*)$/);
    if (h?.[1]) out.push({ kind: 'h', text: h[1] });
    else if (li?.[1]) out.push({ kind: 'li', text: li[1] });
    else if (ol?.[2]) out.push({ kind: 'ol', text: ol[2], n: ol[1] ?? '' });
    else out.push({ kind: 'p', text: line.trim() });
  }
  return out;
}

/** Bold runs (`**x**`) as strong text; backticks and stray markers dropped. */
function Inline({ text }: { text: string }) {
  const parts = text.replace(/`/g, '').split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('**') && p.endsWith('**') && p.length > 4 ? (
          <Text key={i} variant="body-strong">
            {p.slice(2, -2)}
          </Text>
        ) : (
          <Fragment key={i}>{p.replace(/(^|\s)\*(\S[^*]*\S|\S)\*(?=\s|$|[.,;:])/g, '$1$2')}</Fragment>
        ),
      )}
    </>
  );
}

export function Markdown({ text, testID }: { text: string; testID?: string }) {
  return (
    <View className="gap-1.5" testID={testID}>
      {blocksOf(text).map((b, i) =>
        b.kind === 'h' ? (
          <Text key={i} variant="label-strong" className={i === 0 ? '' : 'mt-2'} heading={3}>
            {b.text.replace(/\*\*/g, '')}
          </Text>
        ) : b.kind === 'p' ? (
          <Text key={i} variant="body" className="leading-[22px]">
            <Inline text={b.text} />
          </Text>
        ) : (
          <View key={i} className="flex-row gap-2 pl-1">
            <Text variant="body" tone="muted" className="w-4 leading-[22px]">
              {b.kind === 'ol' ? `${b.n}.` : '•'}
            </Text>
            <Text variant="body" className="min-w-0 flex-1 leading-[22px]">
              <Inline text={b.text} />
            </Text>
          </View>
        ),
      )}
    </View>
  );
}
