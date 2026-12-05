import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Fragment, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';

import { useApiQuery } from '@/api/hooks';
import { play } from '@/copy/play';
import { guideSections, officialRules, type GuideBlock, type GuideItem } from '@/copy/play-guide';
import { Icon, Text, TextLink, cx, useHydrated } from '@/ui';

import { diagrams } from './rules/diagrams';
import { PageTitle, Wrap } from './shared/ui';

const RULE_REF = /(\((?:\d+\.[A-Z][\w.]*|Section \d+[^)]*|Appendix [^)]*|rulebook principles, [^)]*)(?:, (?:\d+\.[A-Z][\w.]*|\d+\.[A-Z]))*\))/g;

/** Inline text: **bold**, and rule numbers in brackets set quieter beside the rule they back. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <Text key={i} variant="body-strong" tone="inherit">
              {part.slice(2, -2)}
            </Text>
          );
        }
        return part.split(RULE_REF).map((bit, j) =>
          j % 2 === 1 ? (
            <Text key={`${i}-${j}`} variant="meta" tone="muted" accessibilityLabel={`${play.rules.ruleRef} ${bit.slice(1, -1)}`}>
              {bit}
            </Text>
          ) : (
            <Fragment key={`${i}-${j}`}>{bit}</Fragment>
          ),
        );
      })}
    </>
  );
}

function Block({ block, testID }: { block: GuideBlock; testID?: string }) {
  if (block.kind === 'p') {
    return (
      <Text variant="body" className="mb-3 max-w-[68ch] leading-[23px]">
        <Inline text={block.text} />
      </Text>
    );
  }
  if (block.kind === 'ul' || block.kind === 'ol') {
    const numberOf = (i: number) => block.items.slice(0, i + 1).filter((x) => !x.indent).length;
    return (
      <View className="mb-3 max-w-[68ch] gap-1.5" role="list">
        {block.items.map((item, i) => {
          return (
            <View key={i} role="listitem" className={cx('flex-row gap-2.5', item.indent && 'pl-7')}>
              <Text variant="body-strong" tone="muted" className="w-5 text-right">
                {block.kind === 'ol' && !item.indent ? `${numberOf(i)}.` : '•'}
              </Text>
              <Text variant="body" className="min-w-0 flex-1 leading-[23px]">
                <Inline text={item.text} />
              </Text>
            </View>
          );
        })}
      </View>
    );
  }
  if (block.kind === 'table') {
    const cols = block.head.length;
    return (
      <View testID={testID} className="mb-4 border border-line">
        <ScrollView horizontal tabIndex={0} showsHorizontalScrollIndicator contentContainerClassName="min-w-full">
          <View role="table" className="min-w-full" style={{ width: cols > 2 ? 820 : undefined }}>
            <View role="row" className="flex-row border-b border-line bg-sunken">
              {block.head.map((h, i) => (
                <Text key={i} role="columnheader" variant="label-strong" className={cx('px-3 py-2', i === 0 && cols > 2 ? 'w-[150px]' : 'flex-1')}>
                  {h}
                </Text>
              ))}
            </View>
            {block.rows.map((row, r) => (
              <View key={r} role="row" className="flex-row border-b border-line-soft">
                {row.map((cell, i) => (
                  <Text key={i} role="cell" variant={i === 0 ? 'label-strong' : 'body-sm'} className={cx('px-3 py-2', i === 0 && cols > 2 ? 'w-[150px]' : 'flex-1')}>
                    <Inline text={cell} />
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    );
  }
  if (block.kind !== 'diagram') return null;
  return (
    <View className="mb-5 gap-5">
      {block.ids.map((id) => {
        const Diagram = diagrams[id];
        return Diagram ? (
          <View key={id}>
            <Diagram />
          </View>
        ) : null;
      })}
      {block.ids.includes('D6') && diagrams.D8 ? <View>{diagrams.D8()}</View> : null}
    </View>
  );
}

function Item({ item }: { item: GuideItem }) {
  return (
    <View nativeID={item.id} className="mb-6">
      <Text variant="display-md" heading={3} className="mb-2">
        {item.title}
      </Text>
      {item.blocks.map((b, i) => (
        <Block key={i} block={b} testID={`${item.id}-${b.kind}-${i}`} />
      ))}
    </View>
  );
}

/** The FLEXON section ends with a way into each tournament's own Rules tab. */
function TournamentRuleLinks() {
  const router = useRouter();
  const q = useApiQuery('tournaments', 'list', { limit: 50 });
  const list = (q.data?.items ?? []).filter((t) => t.status !== 'completed' && t.status !== 'cancelled');
  if (list.length === 0) return null;
  return (
    <View testID="tournament-rule-links" className="mb-6">
      <Text variant="body" className="mb-2">
        {play.rules.tournamentRulesNote}
      </Text>
      {list.map((t) => (
        <View key={t.id} className="flex-row">
          <TextLink testID={`rules-of-${t.id}`} label={t.name} onPress={() => router.push(`/play/t/${t.id}?tab=rules` as Href)} />
        </View>
      ))}
    </View>
  );
}

function Official() {
  const open = (url: string) => void Linking.openURL(url);
  const link = (label: string, url: string, testID: string) => (
    <Pressable
      testID={testID}
      role="link"
      accessibilityLabel={`${label}, ${play.rules.opensNewTab}`}
      onPress={() => open(url)}
      className="min-h-touch flex-row items-center gap-2 rounded-pill border border-outline px-4"
    >
      <Text variant="label-strong">{label}</Text>
      <Icon name="arrow" size={16} />
    </Pressable>
  );
  return (
    <View testID="official-rules" className="mb-6">
      <Text variant="label" tone="muted" className="mb-2">
        {play.rules.official}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {link(play.rules.officialUsa, officialRules.usa, 'official-usa')}
        {link(play.rules.officialGpf, officialRules.gpf, 'official-gpf')}
      </View>
    </View>
  );
}

/** PLAY-041: the pickleball rules guide, with a contents list, diagrams and the settings FLEXON tournaments use. */
export function PlayRulesScreen() {
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ section?: string }>();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef(new Map<string, number>());
  const [laidOut, setLaidOut] = useState(0);
  const jump = (id: string) => {
    const y = offsets.current.get(id);
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: false });
  };
  const target = hydrated && typeof params.section === 'string' ? params.section : null;
  useEffect(() => {
    if (target && laidOut >= guideSections.length) jump(target);
  }, [target, laidOut]);

  return (
    <ScrollView ref={scroll} testID="rules-screen" className="flex-1 bg-bg" contentContainerClassName="pb-16">
      <Wrap className="max-w-[920px]">
        <PageTitle title={play.rules.title} sub={play.rules.sub} />
        <Official />
        <View testID="rules-contents" role="navigation" accessibilityLabel={play.rules.contents} className="mb-8 border-y border-line py-3">
          <Text variant="overline" tone="muted" className="mb-1">
            {play.rules.contents}
          </Text>
          <View className="md:flex-row md:flex-wrap">
            {guideSections.map((s, i) => (
              <Pressable key={s.id} role="link" testID={`contents-${s.id}`} accessibilityLabel={s.title} onPress={() => jump(s.id)} className="min-h-touch flex-row items-center gap-2 md:w-1/2">
                <Text variant="display-sm" tone="muted" className="w-6">
                  {i + 1}
                </Text>
                <Text variant="label-strong">{s.title}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {guideSections.map((s) => (
          <View
            key={s.id}
            nativeID={s.id}
            testID={`section-${s.id}`}
            className="mb-10"
            onLayout={(e) => {
              offsets.current.set(s.id, e.nativeEvent.layout.y);
              setLaidOut(offsets.current.size);
            }}
          >
            <Text variant="section" heading={2} className="mb-3">
              {s.title}
            </Text>
            {s.blocks.map((b, i) => (
              <Block key={i} block={b} testID={`${s.id}-${b.kind}-${i}`} />
            ))}
            {s.items.map((item) => (
              <Item key={item.id} item={item} />
            ))}
            {s.id === 'flexon' ? <TournamentRuleLinks /> : null}
          </View>
        ))}
      </Wrap>
    </ScrollView>
  );
}
