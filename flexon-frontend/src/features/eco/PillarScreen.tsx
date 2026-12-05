import { Link, useRouter } from 'expo-router';
import { Image, Pressable, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { useSession } from '@/api/hooks';
import { eco, type ServicePillar } from '@/copy/eco';
import { pillarArt } from '@/theme';
import {
  Button,
  CourtPerspective,
  CourtTopDown,
  Icon,
  OutlineNumeral,
  SectionHead,
  Tag,
  Text,
  TextLink,
  cx,
} from '@/ui';

import { enquirable, useBusinesses, type BusinessInfo } from './businesses';
import { Column, EcoShell, pillarClass } from './EcoShell';
import { EnquiryForm } from './EnquiryForm';

/** A solid fill in the pillar's court surround colour (the court art's own token), behind the header. */
function PillarFill({ pillar }: { pillar: ServicePillar }) {
  return (
    <View
      aria-hidden
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
    >
      <Svg width="100%" height="100%">
        <Rect x={0} y={0} width="100%" height="100%" fill={pillarArt[pillar].sur} />
      </Svg>
    </View>
  );
}

/** The business's picture as the organiser set it on the home (D-35), or its court art where there is none. */
function PillarPicture({ pillar, business, crop }: { pillar: ServicePillar; business: BusinessInfo; crop: 'full' | 'close' }) {
  if (!business.picture) return <CourtTopDown pillar={pillar} crop={crop} margin={crop === 'full' ? 2 : undefined} motif={pillar} />;
  return (
    <Image
      source={{ uri: business.picture }}
      accessibilityIgnoresInvertColors
      resizeMode="cover"
      testID="pillar-picture"
      className="absolute inset-0 h-full w-full"
      style={{ opacity: business.status === 'coming_soon' ? 0.55 : 1 }}
    />
  );
}

/** The pillar's header: the title in the big condensed face on the pillar colour, its line, its picture. */
function PillarHeader({ pillar, business }: { pillar: ServicePillar; business: BusinessInfo }) {
  return (
    <View testID="pillar-header" className="relative overflow-hidden">
      <PillarFill pillar={pillar} />
      <View aria-hidden className="absolute bottom-0 right-0 top-0 hidden w-[36%] border-l-4 border-ball lg:flex">
        <PillarPicture pillar={pillar} business={business} crop="full" />
      </View>
      <Column className="pb-8 pt-4 md:pb-12 md:pt-6 lg:pb-20">
        <Link href="/" asChild>
          <Pressable
            role="link"
            accessibilityLabel={eco.views.backHome}
            testID="back-home"
            className="min-h-touch flex-row items-center gap-1.5 self-start"
          >
            <Icon name="back" size={18} tone="on-court" />
            <Text variant="label-strong" tone="on-court">
              {eco.views.backHome}
            </Text>
          </Pressable>
        </Link>
        <Text
          heading={1}
          variant="hero"
          tone="on-court"
          className="mt-6 text-[64px] leading-[56px] md:mt-10 md:text-[104px] md:leading-[90px] lg:max-w-[62%] xl:text-[128px] xl:leading-[110px]"
        >
          {business.title}
        </Text>
        <Text
          variant="body-lg"
          tone="on-court"
          testID="pillar-line"
          className="mt-3 max-w-[34ch] text-[18px] leading-[26px] md:text-[22px] md:leading-[31px]"
        >
          {business.line}
        </Text>
      </Column>
      <View aria-hidden className={cx('relative border-t-4 border-ball lg:hidden', business.picture ? 'h-[180px] md:h-[260px]' : 'h-[110px] md:h-[150px]')}>
        <PillarPicture pillar={pillar} business={business} crop="close" />
      </View>
    </View>
  );
}

function WhatWeDo({ pillar }: { pillar: ServicePillar }) {
  const view = eco.views[pillar];
  const c = pillarClass[pillar];
  return (
    <Column className="pt-10 md:pt-14" testID="what-we-do">
      <SectionHead title={eco.views.whatWeDo} />
      <Text variant="body-lg" className="mb-5 max-w-[60ch]">
        {view.intro}
      </Text>
      <View
        role="list"
        accessibilityLabel={eco.views.whatWeDo}
        className="-mx-1.5 flex-row flex-wrap"
      >
        {view.what.map((item, i) => (
          <View
            key={item}
            role="listitem"
            className={cx('w-1/2 p-1.5', view.what.length === 5 ? 'md:w-1/3 xl:w-1/5' : 'md:w-1/4')}
          >
            <View
              className={cx(
                'h-full min-h-[120px] justify-between gap-4 border-t-4 bg-surface p-4',
                c.border,
              )}
            >
              <OutlineNumeral value={String(i + 1).padStart(2, '0')} height={34} tone="muted" />
              <Text variant="card" heading={3}>
                {item}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Column>
  );
}

function HowItWorks({ pillar }: { pillar: ServicePillar }) {
  const c = pillarClass[pillar];
  return (
    <Column className="pt-10 md:pt-14" testID="how-it-works">
      <SectionHead title={eco.views.howItWorks} />
      <View
        role="list"
        accessibilityLabel={eco.views.howItWorks}
        className="gap-px bg-line md:flex-row"
      >
        {eco.views.steps.map((s, i) => (
          <View
            key={s.title}
            role="listitem"
            className="flex-row gap-4 bg-bg py-4 md:flex-1 md:flex-col md:gap-2 md:px-5 md:py-2 md:first:pl-0"
          >
            <Text
              variant="score"
              className={cx('w-10 text-[44px] leading-[44px] md:w-auto', c.text)}
            >
              {i + 1}
            </Text>
            <View className="min-w-0 flex-1 gap-1">
              <Text variant="body-strong" heading={3}>
                {s.title}
              </Text>
              <Text variant="body" tone="muted">
                {s.detail}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Column>
  );
}

/** Pillar notes: Events points players to FLEXON PLAY (C-32); Venues says it is enquiry only (L-01). */
function PillarNote({ pillar }: { pillar: ServicePillar }) {
  const router = useRouter();
  if (pillar === 'builds') return null;
  const c = pillarClass[pillar];
  return (
    <Column className="pt-8" testID="pillar-note">
      <View className={cx('flex-row flex-wrap items-center gap-x-4 gap-y-2 p-4 md:p-5', c.tint)}>
        <Icon name={pillar === 'events' ? 'cup' : 'info'} tone={pillar} />
        <Text variant="body" className="min-w-0 flex-1">
          {pillar === 'events' ? eco.views.events.playNote : eco.views.venues.note}
        </Text>
        {pillar === 'events' ? (
          <TextLink
            label={eco.views.events.playLink}
            onPress={() => router.navigate('/play/tournaments')}
            testID="events-play-link"
          />
        ) : null}
      </View>
    </Column>
  );
}

/**
 * "Our work": framed photo slots in the pillar's court art. Flexon has sent no photos yet, so the section is
 * shown only in the demo build, each frame captioned as a photo to come; the real build shows it once
 * photos exist (rule 5: nothing pretends).
 */
function Photos({ pillar }: { pillar: ServicePillar }) {
  const { demoCodeHint } = useSession();
  if (!demoCodeHint) return null;
  const c = pillarClass[pillar];
  const frames = [
    { crop: 'full' as const, margin: 3, motif: pillar },
    { crop: 'close' as const, margin: -1, motif: 'none' as const },
    { crop: 'full' as const, margin: 9, motif: pillar },
  ];
  return (
    <Column className="pt-10 md:pt-14" testID="photos">
      <SectionHead title={eco.views.photos} />
      <View className="-mx-1.5 flex-row flex-wrap">
        {frames.map((f, i) => (
          <View key={i} className={cx('p-1.5', i === 0 ? 'w-full md:w-1/2' : 'w-1/2 md:w-1/4')}>
            <View
              role="img"
              accessibilityLabel={eco.views.photoPlaceholder}
              testID="photo-placeholder"
              className={cx(
                'relative aspect-[4/3] overflow-hidden border-control',
                c.border,
                i === 0 ? 'md:aspect-auto md:h-full md:min-h-[260px]' : 'md:aspect-[3/4]',
              )}
            >
              <PillarFill pillar={pillar} />
              <CourtTopDown pillar={pillar} crop={f.crop} margin={f.margin} motif={f.motif} />
              <View className="absolute bottom-0 left-0 flex-row items-center gap-1.5 bg-slab px-2.5 py-1.5">
                <Icon name="grid" size={14} tone="on-slab" />
                <Text variant="meta-strong" tone="on-slab" className="text-[12px]">
                  {eco.views.photoPlaceholder}
                </Text>
              </View>
            </View>
          </View>
        ))}
      </View>
    </Column>
  );
}

/**
 * The enquiry band of a business's view: heading on the left from 1024, the form on the right (set to this business)
 * with the WhatsApp and call links, a muted court at its foot. It is no longer on the home (D-35).
 */
function EnquiryBand({ pillar, title, sub, testID = 'enquiry-band' }: { pillar: ServicePillar; title: string; sub: string; testID?: string }) {
  const { all, ready } = useBusinesses();
  // No business takes enquiries (all three Coming soon): no form to offer.
  if (ready && enquirable(all).length === 0) return null;
  return (
    <View
      testID={testID}
      className="relative mt-12 overflow-hidden bg-slab pb-[150px] pt-10 md:mt-16 md:pb-[200px] md:pt-14"
    >
      <CourtPerspective fit="band" muted />
      <Column className="gap-6 lg:flex-row lg:gap-12">
        <View className="lg:w-[40%]">
          <Text
            heading={2}
            variant="hero"
            tone="on-slab"
            className="text-[56px] leading-[50px] md:text-[80px] md:leading-[70px] xl:text-[104px] xl:leading-[90px]"
          >
            {title}
          </Text>
          <Text variant="body-lg" tone="on-slab-muted" className="mt-3 max-w-[40ch]">
            {sub}
          </Text>
        </View>
        <View className="lg:flex-1">
          <EnquiryForm pillar={pillar} />
        </View>
      </Column>
    </View>
  );
}

/** A business the organiser set to Coming soon: it says so and offers nothing, no enquiry form (rule 5, D-32). */
function ComingSoon({ business }: { business: BusinessInfo }) {
  const router = useRouter();
  return (
    <Column className="pb-16 pt-10 md:pb-24 md:pt-14" testID="pillar-coming-soon">
      <View className="max-w-[640px] items-start gap-4">
        <Tag label={eco.home.status.coming_soon} tone="line" />
        <Text variant="display-lg" heading={2}>
          {eco.views.comingSoon.title(business.title)}
        </Text>
        <Text variant="body-lg" tone="muted">
          {eco.views.comingSoon.body}
        </Text>
        <Button label={eco.views.backHome} icon="back" variant="outline" onPress={() => router.navigate('/')} testID="coming-soon-home" />
      </View>
    </Column>
  );
}

/**
 * An information view of FLEXON BUILDS, EVENTS or VENUES (ECO-004 to 006): what, how, photos, enquiry. Its name,
 * line and status are the organiser's from the home (D-32); the body waits until they are read, so a Coming soon
 * business never flashes a form.
 */
export function PillarScreen({ pillar }: { pillar: ServicePillar }) {
  const { all, ready } = useBusinesses();
  const business = all[pillar];
  return (
    <EcoShell title={eco.pageTitle[pillar]} testID={`pillar-${pillar}`}>
      <PillarHeader pillar={pillar} business={business} />
      {!ready ? null : business.status === 'coming_soon' ? (
        <ComingSoon business={business} />
      ) : (
        <>
          <WhatWeDo pillar={pillar} />
          <HowItWorks pillar={pillar} />
          <PillarNote pillar={pillar} />
          <Photos pillar={pillar} />
          <EnquiryBand pillar={pillar} title={eco.views.enquiry} sub={eco.views.enquirySub(business.short)} />
        </>
      )}
    </EcoShell>
  );
}

export const BuildsScreen = () => <PillarScreen pillar="builds" />;
export const EventsScreen = () => <PillarScreen pillar="events" />;
export const VenuesScreen = () => <PillarScreen pillar="venues" />;
