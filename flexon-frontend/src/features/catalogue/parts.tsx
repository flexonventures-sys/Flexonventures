import { Children, createContext, useContext, type ReactNode } from 'react';
import { View } from 'react-native';

import { ThemeScope } from '@/theme';
import { Text, cx } from '@/ui';

/** Catalogue display options shared by every section. */
export const CatalogueContext = createContext<{ compare: boolean }>({ compare: false });

export type SectionProps = {
  id: string;
  title: string;
  intro?: string;
  children: ReactNode;
  /** Full width in compare mode too (light above dark), for things sized by the viewport. */
  wide?: boolean;
  onLayoutY?: (id: string, y: number) => void;
};

/** One group of the catalogue. In compare mode it renders twice: light beside dark. */
export function Section({ id, title, intro, children, wide = false, onLayoutY }: SectionProps) {
  const { compare } = useContext(CatalogueContext);
  return (
    <View
      nativeID={id}
      onLayout={(e) => onLayoutY?.(id, e.nativeEvent.layout.y)}
      className="border-t border-line pb-10 pt-8"
    >
      <View className="px-4 md:px-6 lg:px-8">
        <Text variant="section" heading={2}>
          {title}
        </Text>
        {intro ? (
          <Text variant="body-sm" tone="muted" className="mt-1 max-w-[70ch]">
            {intro}
          </Text>
        ) : null}
      </View>
      {compare ? (
        <View className={cx('mt-5 gap-4', wide ? undefined : 'lg:flex-row')}>
          {(['light', 'dark'] as const).map((scheme) => (
            <ThemeScope key={scheme} scheme={scheme} className={cx('bg-bg py-4', wide ? undefined : 'lg:flex-1')}>
              <Text variant="overline" tone="muted" className="mb-3 px-4 md:px-6 lg:px-8">
                {scheme}
              </Text>
              <View className={wide ? undefined : 'px-4 md:px-6 lg:px-8'}>{children}</View>
            </ThemeScope>
          ))}
        </View>
      ) : (
        <View className={cx('mt-5', wide ? undefined : 'px-4 md:px-6 lg:px-8')}>{children}</View>
      )}
    </View>
  );
}

export type SpecimenProps = {
  label: string;
  children: ReactNode;
  /** Draw on the dark slab. */
  slab?: boolean;
  /** Indent the label to the page gutter (specimens in wide sections). */
  inset?: boolean;
  className?: string;
};

/** One state of a component with its name above it. */
export function Specimen({ label, children, slab = false, inset = false, className }: SpecimenProps) {
  return (
    <View className={cx('gap-2', className)}>
      <Text variant="overline" tone="muted" className={inset ? 'px-4 md:px-6 lg:px-8' : undefined}>
        {label}
      </Text>
      <View className={cx(slab ? 'bg-slab p-3' : undefined)}>{children}</View>
    </View>
  );
}

/** Specimens in a responsive grid: one column on phones, two from md, three (or four) from xl. */
export function Grid({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  const { compare } = useContext(CatalogueContext);
  const cell = cx(
    'w-full',
    cols >= 2 && 'md:w-[47%]',
    !compare && cols === 3 && 'xl:w-[31%]',
    !compare && cols === 4 && 'xl:w-[22.5%]',
  );
  return (
    <View className="flex-row flex-wrap gap-x-6 gap-y-6">
      {Children.toArray(children).map((child, i) => (
        <View key={i} className={cell}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** A horizontal run of small specimens that wraps. */
export function Wrap({ children, className }: { children: ReactNode; className?: string }) {
  return <View className={cx('flex-row flex-wrap items-center gap-2.5', className)}>{children}</View>;
}
