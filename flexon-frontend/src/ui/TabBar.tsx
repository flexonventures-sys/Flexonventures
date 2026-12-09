import { View } from 'react-native';

import { kit } from '@/copy/en';
import { kitStyle } from '@/theme';

import { Icon, type IconName } from './art/Icon';
import { Pattern } from './brand/Pattern';
import { cx } from './cx';
import { PressScale } from './motion/PressScale';
import { SlidingIndicator } from './motion/SlidingIndicator';
import { slantEnds } from './slant';
import { Badge } from './Tag';
import { Text } from './Text';

export type NavItem = {
  key: string;
  label: string;
  icon: IconName;
  /** Red count on the item. */
  badge?: number;
  /** What the count means, spoken: "3 live". */
  badgeLabel?: string;
};

export type NavProps = {
  items: readonly NavItem[];
  activeKey: string;
  onChange: (key: string) => void;
  testID?: string;
};

function spoken(item: NavItem): string {
  return item.badge ? `${item.label}, ${item.badgeLabel ?? kit.nav.badge(item.badge, '')}`.trim() : item.label;
}

/** The phone tab bar: four tabs, a short bar slides over the active one. Hidden from lg (SideRail takes over). */
export function TabBar({ items, activeKey, onChange, testID }: NavProps) {
  // A route that is not a tab (alerts, log in, rules) marks no tab.
  const index = items.findIndex((i) => i.key === activeKey);
  return (
    <View testID={testID} role="navigation" accessibilityLabel={kit.nav.sections} className="border-t border-nav-line bg-nav lg:hidden">
      <View role="tablist" className="relative mx-auto w-full max-w-[640px] flex-row">
        {items.map((item) => {
          const active = item.key === activeKey;
          return (
            <PressScale
              key={item.key}
              role="tab"
              aria-selected={active}
              aria-current={active ? 'page' : undefined}
              accessibilityLabel={spoken(item)}
              onPress={() => onChange(item.key)}
              className="h-[60px] flex-1 items-center justify-center gap-1"
            >
              <Icon name={item.icon} size={23} tone={active ? 'tab-on' : 'muted'} />
              <Text
                variant="caption"
                tone="inherit"
                className={active ? 'font-sans-bold text-tab-on' : 'font-sans-semibold text-muted'}
              >
                {item.label}
              </Text>
              {item.badge ? (
                <View className="absolute left-1/2 top-[7px] ml-1.5">
                  <Badge count={item.badge} />
                </View>
              ) : null}
            </PressScale>
          );
        })}
        {index >= 0 ? (
          <SlidingIndicator
            index={index}
            count={items.length}
            trackClassName={cx('left-0 right-0 -top-px', kitStyle.indicator > 3 ? 'h-[4px]' : 'h-[3px]')}
            className="items-center"
            innerClassName="w-10 bg-tab-on"
            innerStyle={slantEnds()}
            testID={testID ? `${testID}-indicator` : undefined}
          />
        ) : null}
      </View>
    </View>
  );
}

export type SideRailProps = NavProps & {
  /** Two short lines at the foot: the event and the place. */
  footer?: string;
  /** A second group under the destinations, with its own small heading (the FLEXON pillars on Play). */
  secondary?: { label: string; items: readonly NavItem[]; onChange: (key: string) => void };
  /** `slab`: the dark rail of the organiser and team owner consoles (in a style with a brand mark). */
  tone?: 'page' | 'slab';
};

/**
 * The side rail from lg: the same destinations. With a brand mark the active one is a tinted row with a bar at its
 * left edge (on the slab: a lighter row with a lime bar, over the brand's F marks); without one, a solid pill.
 */
export function SideRail({ items, activeKey, onChange, footer, secondary, tone = 'page', testID }: SideRailProps) {
  const branded = kitStyle.mark === 'logo';
  const slab = tone === 'slab' && branded;
  return (
    <View
      testID={testID}
      role="navigation"
      accessibilityLabel={kit.nav.sections}
      className={cx(
        'relative hidden w-rail overflow-hidden px-4 py-4 lg:flex',
        slab ? 'bg-slab' : 'border-r border-nav-line bg-nav',
      )}
    >
      {slab ? <Pattern kind="fmark" onSlab className="bottom-0 left-0 right-0 h-[200px]" /> : null}
      {items.map((item) => {
        const active = item.key === activeKey;
        return (
          <PressScale
            key={item.key}
            role="link"
            aria-current={active ? 'page' : undefined}
            accessibilityLabel={spoken(item)}
            onPress={() => onChange(item.key)}
            className={cx(
              'mb-1 h-12 w-full flex-row items-center gap-3 px-3.5',
              slab
                ? active
                  ? 'bg-slab-2'
                  : undefined
                : branded
                  ? active
                    ? 'bg-play-tint'
                    : undefined
                  : cx('rounded-pill', active ? 'bg-primary' : undefined),
            )}
          >
            {branded && active ? (
              <View aria-hidden className={cx('absolute bottom-2.5 left-0 top-2.5 w-1', slab ? 'bg-ball' : 'bg-tab-on')} />
            ) : null}
            <Icon
              name={item.icon}
              size={20}
              tone={slab ? (active ? 'on-slab' : 'on-slab-muted') : active ? (branded ? 'tab-on' : 'on-primary') : 'muted'}
            />
            <Text
              variant="body"
              tone="inherit"
              className={cx(
                'flex-1',
                active ? 'font-sans-bold' : 'font-sans-semibold',
                slab
                  ? active
                    ? 'text-on-slab'
                    : 'text-on-slab-muted'
                  : active
                    ? branded
                      ? 'text-text'
                      : 'text-on-primary'
                    : 'text-muted',
              )}
            >
              {item.label}
            </Text>
            {item.badge ? <Badge count={item.badge} onSlab={slab} /> : null}
          </PressScale>
        );
      })}
      {secondary ? (
        <View role="group" accessibilityLabel={secondary.label} className="mt-4 border-t border-line pt-4">
          <Text variant="overline" tone="muted" className="mb-1.5 px-3.5">
            {secondary.label}
          </Text>
          {secondary.items.map((item) => (
            <PressScale
              key={item.key}
              role="link"
              accessibilityLabel={item.label}
              onPress={() => secondary.onChange(item.key)}
              className="h-11 w-full flex-row items-center gap-3 rounded-pill px-3.5"
            >
              <Icon name={item.icon} size={18} tone="muted" />
              <Text variant="label" tone="muted" className="flex-1">
                {item.label}
              </Text>
            </PressScale>
          ))}
        </View>
      ) : null}
      <View className="flex-1" />
      {footer ? (
        <Text variant="meta" tone={slab ? 'on-slab-muted' : 'muted'} className="px-3.5 leading-[19px]">
          {footer}
        </Text>
      ) : null}
    </View>
  );
}
