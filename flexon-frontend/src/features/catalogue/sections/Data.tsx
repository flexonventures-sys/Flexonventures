import { useEffect, useState } from 'react';
import { View } from 'react-native';

import {
  AppBar,
  Avatar,
  Button,
  CountdownRing,
  FormSquares,
  KV,
  Rail,
  SideRail,
  StatTile,
  TabBar,
  Text,
  TournamentTile,
  type TournamentTileProps,
} from '@/ui';
import { staticColors } from '@/theme';

import { orgNav, playNav } from '../fixtures';
import { Grid, Section, Specimen, Wrap } from '../parts';

/** A stand-in photo for the photo avatar: an ink and paper square, as a data URL. */
const samplePhoto = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><rect width="4" height="4" fill="${staticColors.ink}"/><rect y="2" width="4" height="2" fill="${staticColors.paper}"/></svg>`,
)}`;

type SectionHook = { onLayoutY: (id: string, y: number) => void };

export function NavSection({ onLayoutY }: SectionHook) {
  const [logged, setLogged] = useState(false);
  const [unread, setUnread] = useState(2);
  const [tab, setTab] = useState('home');
  const [orgTab, setOrgTab] = useState('today');
  return (
    <Section
      id="nav"
      title="Top bar and navigation"
      intro="Tab bar on phones and tablets; the side rail takes over from 1024 px."
      wide
      onLayoutY={onLayoutY}
    >
      <View className="gap-4">
        <Specimen
          label="AppBar: FLEXON PLAY, logged out (tap Log in, tap the bell)"
          className="px-4 md:px-6 lg:px-8"
        >
          <AppBar
            variant="play"
            unread={unread}
            onBell={() => setUnread(0)}
            onLogin={() => setLogged(true)}
            user={logged ? { name: 'Aarav Sen' } : undefined}
            onAccount={() => setLogged(false)}
          />
        </Specimen>
        <Specimen
          label="AppBar: FLEXON PLAY, logged in, no alerts"
          className="px-4 md:px-6 lg:px-8"
        >
          <AppBar variant="play" unread={0} user={{ name: 'Aarav Sen' }} />
        </Specimen>
        <Specimen label="AppBar: FLEXON home" className="px-4 md:px-6 lg:px-8">
          <AppBar variant="home" />
        </Specimen>
        <Specimen label="AppBar: Organiser" className="px-4 md:px-6 lg:px-8">
          <AppBar variant="organiser" user={{ name: 'S. Mukherjee' }} />
        </Specimen>
        <Specimen label="AppBar: Team owner" className="px-4 md:px-6 lg:px-8">
          <AppBar variant="owner" user={{ name: 'Aarav Sen' }} />
        </Specimen>
        <Specimen
          label="AppBar: Team owner with Log out (the pill shows from 768 px)"
          className="px-4 md:px-6 lg:px-8"
        >
          <AppBar variant="owner" user={{ name: 'Aarav Sen' }} onLogout={() => undefined} />
        </Specimen>
        <Specimen
          label="TabBar (phone and tablet; hidden from lg)"
          className="px-4 md:px-6 lg:px-8"
        >
          <TabBar items={playNav} activeKey={tab} onChange={setTab} />
          <Text variant="meta" tone="muted" className="px-4 pt-3">
            On a view that is not a tab (alerts, log in): no tab is marked.
          </Text>
          <TabBar items={playNav} activeKey="" onChange={setTab} testID="cmp-tabbar-none" />
          <View className="mt-3">
            <TabBar items={orgNav} activeKey={orgTab} onChange={setOrgTab} />
          </View>
          <Text variant="meta" tone="muted" className="mt-2 hidden lg:flex">
            The tab bar is hidden at this width: the side rail below replaces it.
          </Text>
        </Specimen>
        <Specimen label="SideRail (from lg)" className="px-4 md:px-6 lg:px-8">
          <View className="h-[340px] flex-row border border-line">
            <SideRail
              items={playNav}
              activeKey={tab}
              onChange={setTab}
              footer={'Kolkata Open 2026\nFlexon Arena, Salt Lake'}
            />
            <View className="flex-1 items-center justify-center p-4">
              <Text
                variant="meta"
                tone="muted"
                className="text-center"
              >{`Active: ${tab}. Below 1024 px the rail is hidden.`}</Text>
            </View>
          </View>
        </Specimen>
        <Specimen
          label="SideRail with a second group (Play: the pillars)"
          className="px-4 md:px-6 lg:px-8"
        >
          <View className="h-[520px] flex-row border border-line">
            <SideRail
              items={playNav}
              activeKey={tab}
              onChange={setTab}
              secondary={{
                label: 'FLEXON',
                items: [
                  { key: 'home', label: 'FLEXON home', icon: 'home' },
                  { key: 'builds', label: 'Builds', icon: 'grid' },
                  { key: 'events', label: 'Events', icon: 'cal' },
                  { key: 'venues', label: 'Venues', icon: 'arrow' },
                ],
                onChange: setTab,
              }}
            />
            <View className="flex-1 items-center justify-center p-4">
              <Text
                variant="meta"
                tone="muted"
                className="text-center"
              >{`Last pressed: ${tab}`}</Text>
            </View>
          </View>
        </Specimen>
      </View>
    </Section>
  );
}

export function DataSection({ onLayoutY }: SectionHook) {
  const [on, setOn] = useState(3);
  const [left, setLeft] = useState(18 * 60 + 42);
  useEffect(() => {
    const id = setInterval(() => setLeft((l) => (l > 0 ? l - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <Section id="data" title="Stats, people and time" onLayoutY={onLayoutY}>
      <Grid>
        <Specimen label="KV stat grid (On court rolls)">
          <KV
            items={[
              { label: 'Played', value: 19, unit: 'of 42' },
              { label: 'On court', value: on, unit: 'of 4', rolling: true },
              { label: 'Next start', value: '12:30', unit: 'PM' },
              { label: 'Schedule', value: 'On time', tone: 'ok' },
            ]}
          />
          <View className="mt-2 flex-row gap-2">
            <Button label="Start Court 4" size="sm" onPress={() => setOn(4)} />
            <Button label="Reset" size="sm" variant="outline" onPress={() => setOn(3)} />
          </View>
        </Specimen>
        <Specimen label="StatTile: page and slab">
          <View className="flex-row gap-2">
            <StatTile label="Collected" value="₹42,000" note="of ₹56,000" />
            <StatTile
              label="Flexon rating"
              value="4.21"
              note="+0.12 this month"
              noteTone="ok"
              highlight
            />
          </View>
          <View className="mt-2 flex-row gap-2">
            <StatTile label="Matches" value={41} onSlab />
            <StatTile label="Win rate" value="76%" onSlab highlight />
          </View>
          <View className="mt-2 flex-row gap-2">
            <StatTile label="Matches" value={42} onSlab compact />
            <StatTile label="Won" value={32} onSlab compact />
            <StatTile label="Win rate" value="78%" onSlab compact />
          </View>
        </Specimen>
        <Specimen label="Avatar: blue, green, black; sizes; photo">
          <Wrap>
            <Avatar name="Vikram Rao" tone="blue" />
            <Avatar name="Aarav Sen" tone="green" />
            <Avatar name="Kabir Mehta" tone="black" />
            <Avatar name="S. Mukherjee" tone="black" size="sm" />
            <Avatar name="Ananya Bose" size="lg" />
            <Avatar name="Pooja Gupta" size="xl" />
            <Avatar name="Aditya Jain" size="xl" photoUrl={samplePhoto} />
          </Wrap>
        </Specimen>
        <Specimen label="Form squares: page and slab">
          <Wrap>
            <FormSquares
              results={['W', 'W', 'W', 'L', 'W']}
              accessibilityLabel="Form: won, won, won, lost, won"
            />
            <View className="bg-slab p-2">
              <FormSquares
                results={['W', 'L', 'L', 'W', 'W']}
                onSlab
                accessibilityLabel="Form: won, lost, lost, won, won"
              />
            </View>
          </Wrap>
        </Specimen>
        <Specimen label="CountdownRing: ticking, and closed" slab>
          <Wrap>
            <CountdownRing
              secondsLeft={left}
              totalSeconds={1800}
              caption="left to submit"
              accessibilityLabel="Time left to submit"
            />
            <CountdownRing
              secondsLeft={0}
              totalSeconds={1800}
              caption="window closed"
              accessibilityLabel="Time left to submit"
              size={96}
            />
          </Wrap>
        </Specimen>
      </Grid>
    </Section>
  );
}

export const tiles: (TournamentTileProps & { key: string })[] = [
  {
    key: 'diwali',
    status: { label: 'Entries open', tone: 'open' },
    stamp: { day: '24', month: 'Oct' },
    name: 'Diwali Doubles Bash 2026',
    meta: '24 to 25 Oct, Flexon Arena, Salt Lake',
    places: 50 / 80,
    placesLabel: '50 of 80 places taken, closes 18 Oct',
    cta: { label: 'Enter, ₹1,400 per pair', onPress: () => {} },
  },
  {
    key: 'league',
    status: { label: 'League', tone: 'white' },
    stamp: { day: '7', month: 'Nov' },
    art: 'close',
    name: 'Flexon Team League 2026',
    meta: '7 to 15 Nov',
    places: 5 / 8,
    placesLabel: '5 of 8 teams',
  },
  {
    key: 'open',
    status: { label: 'Live now', tone: 'live' },
    stamp: { dayOfEvent: '3' },
    art: 'perspective',
    name: 'Kolkata Open 2026',
    meta: 'Flexon Arena, Salt Lake',
    placesLabel: 'Day 3 of 4, quarter-finals on 4 courts',
  },
];

export function RailSection({ onLayoutY }: SectionHook) {
  return (
    <Section
      id="rail"
      title="Rail"
      intro="Snaps card by card with a peek of the next card and position dots; dots hide when everything fits."
      wide
      onLayoutY={onLayoutY}
    >
      <Specimen label="Tournaments rail (scroll it)" inset className="mb-6">
        <Rail
          title="Tournaments"
          data={[
            ...tiles,
            {
              ...tiles[0],
              key: 'summer',
              name: 'Summer Slam 2027',
              status: { label: 'Entries open', tone: 'open' },
              stamp: { day: '12', month: 'Jun' },
            } as (typeof tiles)[number],
          ]}
          keyExtractor={(t) => t.key}
          itemWidth={272}
          renderItem={(t) => <TournamentTile {...t} />}
          testID="rail-tournaments"
        />
      </Specimen>
      <Specimen label="One card: no dots" inset>
        <Rail
          title="Champions"
          data={[tiles[1]]}
          keyExtractor={(t) => t?.key ?? 'x'}
          itemWidth={272}
          renderItem={(t) => (t ? <TournamentTile {...t} /> : <View />)}
        />
      </Specimen>
    </Section>
  );
}
