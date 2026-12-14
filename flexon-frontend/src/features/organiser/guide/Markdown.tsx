/** Production: IV-AI's replies drawn from their Markdown: headings, bullets (nested), numbered lines, bold, tables. */
import { Fragment } from 'react';
import { View } from 'react-native';

import { Text, cx } from '@/ui';

type Block = { kind: 'h' | 'p' | 'li' | 'ol'; text: string; n?: string; depth?: number };

// The guide's own section titles, for a model that writes them as plain lines.
const SECTION = /^(summary|in the builder|step \d\s*[·.:-][^.]{0,40}|what the builder can.?t do|before you publish|one-line summary)\s*:?$/i;

export function blocksOf(markdown: string): Block[] {
  const out: Block[] = [];
  let header: string[] | null = null;
  for (const raw of markdown.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      header = null;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) continue;
    // A table row: the header row names the cells, each later row becomes one line ("Name: x · Fee: y").
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const cells = line.trim().slice(1, -1).split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
      if (!header) {
        header = cells;
        continue;
      }
      const head = header;
      const two = head.length === 2 && /^(label|field|setting|option)$/i.test(head[0] ?? '');
      out.push({ kind: 'li', depth: 0, text: two ? `${cells[0] ?? ''}: ${cells[1] ?? ''}` : cells.map((c, i) => (head[i] ? `${head[i]}: ${c}` : c)).join(' · ') });
      continue;
    }
    header = null;
    const h = line.match(/^#{1,6}\s+(.*)$/);
    const strong = line.match(/^\s*\*\*([^*]+)\*\*:?\s*$/);
    const li = line.match(/^(\s*)[-*•+]\s+(.*)$/);
    const ol = line.match(/^\s*(\d{1,2})[.)]\s+(.*)$/);
    if (h?.[1]) out.push({ kind: 'h', text: h[1] });
    else if (strong?.[1]) out.push({ kind: 'h', text: strong[1] });
    else if (SECTION.test(line.trim())) out.push({ kind: 'h', text: line.trim().replace(/:$/, '') });
    else if (li?.[2]) out.push({ kind: 'li', text: li[2], depth: Math.min(2, Math.floor((li[1] ?? '').replace(/\t/g, '  ').length / 2)) });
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
          <View key={i} className={cx('flex-row gap-2', b.depth === 2 ? 'pl-9' : b.depth === 1 ? 'pl-5' : 'pl-1')}>
            <Text variant="body" tone="muted" className="w-4 leading-[22px]">
              {b.kind === 'ol' ? `${b.n}.` : b.depth ? '◦' : '•'}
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
