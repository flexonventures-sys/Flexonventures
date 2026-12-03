import { Pressable, View } from 'react-native';

import { kit } from '@/copy/en';

import { Icon, type IconName } from './art/Icon';
import { cx } from './cx';
import { SlidingIndicator } from './motion/SlidingIndicator';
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

/** The phone tab bar: four tabs, a 3 px bar slides over the active one. Hidden from lg (SideRail takes over). */
export function TabBar({ items, activeKey, onChange, testID }: NavProps) {
  // A route that is not a tab (alerts, log in, rules) marks no tab.
  const index = items.findIndex((i) => i.key === activeKey);
  return (
    <View testID={testID} role="navigation" accessibilityLabel={kit.nav.sections} className="border-t border-line bg-bg lg:hidden">
      <View role="tablist" className="relative mx-auto w-full max-w-[640px] flex-row">
        {items.map((item) => {
          const active = item.key === activeKey;
          return (
            <Pressable
              key={item.key}
              role="tab"
              aria-selected={active}
              aria-current={active ? 'page' : undefined}
              accessibilityLabel={spoken(item)}
              onPress={() => onChange(item.key)}
              className="h-[60px] flex-1 items-center justify-center gap-[3px]"
            >
              <Icon name={item.icon} size={23} tone={active ? 'text' : 'muted'} />
              <Text variant="caption" tone={active ? 'default' : 'muted'} className={cx('text-[12px]', active ? 'font-sans-bold' : 'font-sans-semibold')}>
                {item.label}
              </Text>
              {item.badge ? (
                <View className="absolute left-1/2 top-[7px] ml-1.5">
                  <Badge count={item.badge} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {index >= 0 ? (
          <SlidingIndicator
            index={index}
            count={items.length}
            trackClassName="left-0 right-0 -top-px h-[3px]"
            innerClassName="mx-[30%] bg-text"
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
};

/** The side rail from lg: the same destinations as pills; the active one is solid. */
export function SideRail({ items, activeKey, onChange, footer, secondary, testID }: SideRailProps) {
  return (
    <View
      testID={testID}
      role="navigation"
      accessibilityLabel={kit.nav.sections}
      className="hidden w-rail border-r border-line bg-bg px-3.5 py-[18px] lg:flex"
    >
      {items.map((item) => {
        const active = item.key === activeKey;
        return (
          <Pressable
            key={item.key}
            role="link"
            aria-current={active ? 'page' : undefined}
            accessibilityLabel={spoken(item)}
            onPress={() => onChange(item.key)}
            className={cx('mb-1 h-12 w-full flex-row items-center gap-3 rounded-pill px-3.5', active ? 'bg-text' : undefined)}
          >
            <Icon name={item.icon} size={20} tone={active ? 'bg' : 'muted'} />
            <Text variant="body" tone={active ? 'bg' : 'muted'} className={cx('flex-1', active ? 'font-sans-bold' : 'font-sans-semibold')}>
              {item.label}
            </Text>
            {item.badge ? <Badge count={item.badge} /> : null}
          </Pressable>
        );
      })}
      {secondary ? (
        <View role="group" accessibilityLabel={secondary.label} className="mt-4 border-t border-line pt-4">
          <Text variant="overline" tone="muted" className="mb-1.5 px-3.5">
            {secondary.label}
          </Text>
          {secondary.items.map((item) => (
            <Pressable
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
            </Pressable>
          ))}
        </View>
      ) : null}
      <View className="flex-1" />
      {footer ? (
        <Text variant="meta" tone="muted" className="px-3.5 leading-[19px]">
          {footer}
        </Text>
      ) : null}
    </View>
  );
}
