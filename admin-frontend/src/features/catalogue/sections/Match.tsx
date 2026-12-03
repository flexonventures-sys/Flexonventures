import { useState } from 'react';
import { View } from 'react-native';

import {
  Band,
  Bracket,
  Button,
  ConnectionPill,
  CourtCard,
  Hero,
  MatchRow,
  MomentumStrip,
  OfflineStrip,
  UpdateBanner,
  Rail,
  RallyFeedRow,
  Scoreboard,
  SectionHead,
  SlideToConfirm,
  StandingsTable,
  StripCard,
  Text,
  TextLink,
  TournamentTile,
  type MomentumRally,
  type StripCardProps,
} from '@/ui';

import { boardFrames, bracket, feedSeed, momentumSeed, standings, teamA, teamB } from '../fixtures';
import { Grid, Section, Specimen, Wrap } from '../parts';
import { tiles } from './Data';

import { staticColors } from '@/theme';

/** A stand-in cover photo: a striped court-blue picture, as a data URL. */
const sampleCover = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="${staticColors.ink}"/><rect y="5" width="16" height="4" fill="${staticColors.paper}"/></svg>`,
)}`;

type SectionHook = { onLayoutY: (id: string, y: number) => void };

export function HeroSection({ onLayoutY }: SectionHook) {
  const [pressed, setPressed] = useState('');
  return (
    <Section
      id="hero"
      title="Hero"
      intro="Static by decision D-19: the headline, the holed ball and the perspective court with a ball at rest. The Live dot is the only motion."
      wide
      onLayoutY={onLayoutY}
    >
      <Text variant="meta" tone="muted" className="mb-3 px-4 md:px-6 lg:px-8">
        {pressed ? `Pressed: ${pressed}` : 'Both pills report here when pressed.'}
      </Text>
      <View testID="cmp-hero">
        <Hero
          lines={['Kolkata', 'Open']}
          title="Kolkata Open 2026"
          kicker="Day 3 of 4, quarter-finals on 4 courts"
          body="Follow every rally from Flexon Arena, Salt Lake. Scores update the moment the referee taps."
          primary={{ label: 'Live matches', onPress: () => setPressed('Live matches') }}
          secondary={{ label: 'Tournament page', onPress: () => setPressed('Tournament page') }}
          liveLink={{ label: 'Court 1, live', onPress: () => setPressed('Court 1, live') }}
        />
      </View>
    </Section>
  );
}

export function TilesSection({ onLayoutY }: SectionHook) {
  return (
    <Section id="tiles" title="Tournament tiles" intro="Three art crops: full court, close-up, perspective for the live event." onLayoutY={onLayoutY}>
      <Grid>
        {tiles.map(({ key, ...t }) => (
          <Specimen key={key} label={`${t.status.label}${t.art ? `, ${t.art}` : ', full'}`}>
            <View testID={key === 'diwali' ? 'cmp-tile' : undefined} className="self-start">
              <TournamentTile {...t} />
            </View>
          </Specimen>
        ))}
        <Specimen label="With a cover photo">
          <TournamentTile
            cover={sampleCover}
            status={{ label: 'Entries open', tone: 'open' }}
            stamp={{ day: '13', month: 'Dec' }}
            name="Winter Open 2026"
            meta="13 to 14 Dec, Flexon Arena, Salt Lake"
            placesLabel="Next: step 2 of 6, Entries open"
          />
        </Specimen>
        <Specimen label="Full, long name, fill width">
          <TournamentTile
            width="fill"
            status={{ label: 'Entries open', tone: 'open' }}
            stamp={{ day: '18', month: 'Dec' }}
            name="Flexon Winter Invitational Mixed Doubles Championship 2026"
            meta="18 to 21 Dec, Flexon Arena, Salt Lake and New Town courts"
            places={1}
            placesLabel="Full. 6 on the waitlist"
            cta={{ label: 'Join the waitlist', onPress: () => {} }}
          />
        </Specimen>
      </Grid>
    </Section>
  );
}

const strips: (StripCardProps & { key: string })[] = [
  {
    key: 'c1',
    court: 1,
    category: "Men's doubles open",
    a: 'Sen / Mehta',
    b: 'Rao / Nair',
    games: [{ a: 11, b: 5 }],
    points: { a: 6, b: 6 },
    serving: 'a',
    footer: 'Game 2. Sen / Mehta serving, second server',
  },
  {
    key: 'c2',
    court: 2,
    category: "Women's doubles",
    a: 'Kapoor / Bose',
    b: 'Shah / Iyer',
    points: { a: 7, b: 3 },
    serving: 'a',
    footer: 'Game 1. Kapoor / Bose serving',
  },
  {
    key: 'c3',
    court: 3,
    category: "Men's singles",
    a: 'Das',
    b: 'Malhotra',
    points: { a: 12, b: 7 },
    serving: 'b',
    footer: 'One game to 15, rally scoring. Malhotra serving',
  },
  { key: 'c4', court: 4, category: 'Mixed doubles 3.5', a: 'Jain / Pillai', b: 'Qureshi / Gupta', state: 'next', nextTime: '12:30 PM', footer: 'Group A' },
];

export function ScoreSection({ onLayoutY }: SectionHook) {
  const [c1, setC1] = useState(0);
  const frames = boardFrames;
  const f = frames[Math.min(c1, frames.length - 2)] ?? frames[0];
  const live = strips.map((s) =>
    s.key === 'c1' && f ? { ...s, points: f.points, serving: f.serving, footer: f.status } : s,
  );
  return (
    <Section id="score" title="Strip cards and match rows" intro="The serving dot slides on a side out; the yellow boxes roll." onLayoutY={onLayoutY}>
      <View className="mb-4 flex-row gap-2">
        <Button label="Next rally on Court 1" size="sm" onPress={() => setC1((n) => (n + 1) % (frames.length - 1))} />
      </View>
      <Specimen label="On court now (band and rail)">
        <Band className="-mx-4 md:-mx-6 lg:-mx-8">
          <View className="px-4 md:px-6 lg:px-8">
            <SectionHead title="On court now" onSlab trailing={<TextLink label="All matches" tone="on-slab" />} />
          </View>
          <Rail
            title="On court now"
            onSlab
            data={live}
            keyExtractor={(s) => s.key}
            itemWidth={292}
            renderItem={({ key, ...s }) => (
              <View testID={key === 'c1' ? 'cmp-strip' : undefined}>
                <StripCard {...s} onPress={() => {}} />
              </View>
            )}
          />
        </Band>
      </Specimen>
      <View className="mt-6">
        <Grid cols={2}>
          <Specimen label="Strip card: final, long names" slab>
            <StripCard
              court={2}
              category="Women's doubles open, Semi-final 2"
              a="Chattopadhyay / Venkataraman"
              b="Bose / Kapoor"
              state="final"
              winner="b"
              games={[
                { a: 9, b: 11 },
                { a: 11, b: 8 },
                { a: 7, b: 11 },
              ]}
              points={{ a: 1, b: 2 }}
              footer="Final. Bose / Kapoor won 2-1"
            />
          </Specimen>
          <Specimen label="Match rows: live, next, final">
            <View className="border-t border-line">
              {live.slice(0, 1).map(({ key, footer: _footer, category, ...s }) => (
                <MatchRow key={key} {...s} category={`${category}, Quarter-final 1`} onPress={() => {}} />
              ))}
              <MatchRow court={4} category="Mixed doubles 3.5, Group A" a="Jain / Pillai" b="Qureshi / Gupta" state="next" nextTime="12:30 PM" />
              <MatchRow
                court={2}
                category="Women's doubles, Quarter-final 2"
                a="Kapoor / Bose"
                b="Shah / Iyer"
                state="final"
                winner="a"
                games={[
                  { a: 11, b: 4 },
                  { a: 11, b: 9 },
                ]}
                points={{ a: 2, b: 0 }}
              />
            </View>
          </Specimen>
        </Grid>
      </View>
    </Section>
  );
}

export function ScoreboardSection({ onLayoutY }: SectionHook) {
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<'up' | 'down'>('up');
  const frame = boardFrames[i] ?? boardFrames[0];
  if (!frame) return null;
  const last = boardFrames.length - 1;
  const step = (to: number) => {
    const next = Math.max(0, Math.min(last, to));
    setDir(next < i ? 'down' : 'up');
    setI(next);
  };
  const board = (f: typeof frame, extra: { fresh?: boolean; testID?: string } = {}) => (
    <Scoreboard
      a={teamA}
      b={teamB}
      games={f.games}
      points={f.points}
      serving={f.serving}
      server={f.server}
      call={f.call}
      status={f.status}
      gamePoint={f.gamePoint}
      matchPoint={f.matchPoint}
      winner={f.winner ?? null}
      newGame={extra.fresh}
      direction={dir}
      result={f.result ?? null}
      testID={extra.testID}
    />
  );
  return (
    <Section
      id="scoreboard"
      title="Scoreboard"
      intro="Step through game 2: points roll (down on undo), the serving ball slides and turns on a side out, game point shows the flag and a yellow outline, the last rally leaves a static result line."
      onLayoutY={onLayoutY}
    >
      <Grid cols={2}>
        <Specimen label={`Interactive: frame ${i + 1} of ${last + 1}`} slab>
          <View testID="cmp-scoreboard">{board(frame, { fresh: true, testID: 'sb-live' })}</View>
          <View className="mt-3.5 flex-row flex-wrap gap-2.5">
            <Button label="Undo" variant="slab" size="sm" icon="undo" onPress={() => step(i - 1)} disabled={i === 0} />
            <Button label="Next rally" variant="slab" size="sm" onPress={() => step(i + 1)} disabled={i === last} />
            <Button label="Jump to match point" variant="slab" size="sm" onPress={() => step(last - 1)} />
            <Button label="Reset" variant="slab" size="sm" onPress={() => step(0)} />
          </View>
        </Specimen>
        <Specimen label="Serving: second team, first server" slab>
          {board(boardFrames[2] ?? frame)}
        </Specimen>
        <Specimen label="Match point" slab>
          {board(boardFrames[last - 1] ?? frame)}
        </Specimen>
        <Specimen label="Won (final), with the result line" slab>
          {board(boardFrames[last] ?? frame)}
        </Specimen>
        <Specimen label="Game won: result line until the next rally" slab>
          <Scoreboard
            a={teamA}
            b={teamB}
            games={[{ a: 11, b: 8 }]}
            points={{ a: 0, b: 0 }}
            serving="b"
            server={2}
            call="0-0-2"
            status="Game 2. Rao / Nair serving, second server"
            result="Game 1 to Sen / Mehta, 11-8"
          />
        </Specimen>
        <Specimen label="Singles, no server dots, long names" slab>
          <Scoreboard
            a={{ players: ['Siddharth Chattopadhyay'], short: 'Chattopadhyay' }}
            b={{ players: ['Malhotra'], short: 'Malhotra' }}
            games={[]}
            points={{ a: 12, b: 7 }}
            serving="b"
            server={0}
            call="7-12"
            status="One game to 15, rally scoring. Malhotra serving"
          />
        </Specimen>
      </Grid>
    </Section>
  );
}

export function FeedSection({ onLayoutY }: SectionHook) {
  const [rallies, setRallies] = useState<MomentumRally[]>(momentumSeed);
  const [feed, setFeed] = useState<{ call: string; text: string; outcome: string; time: string; isNew?: boolean }[]>([...feedSeed]);
  const add = () => {
    const winner = rallies.length % 3 === 0 ? 'b' : 'a';
    setRallies((r) => [...r.slice(-23), { winner, point: winner === 'a' }]);
    setFeed((f) => [
      { call: `${7 + (f.length % 4)}-6-2`, text: `Rally to ${winner === 'a' ? 'Sen / Mehta' : 'Rao / Nair'}.`, outcome: winner === 'a' ? 'Point' : 'Second server', time: '11:35 AM', isNew: true },
      ...f.map((x) => ({ ...x, isNew: false })).slice(0, 5),
    ]);
  };
  return (
    <Section id="feed" title="Momentum and rally feed" onLayoutY={onLayoutY}>
      <Button label="Add a rally" size="sm" onPress={add} className="mb-4" />
      <Grid cols={2}>
        <Specimen label="MomentumStrip (last 24 rallies)">
          <MomentumStrip rallies={rallies} a="Sen / Mehta" b="Rao / Nair" animateLast />
        </Specimen>
        <Specimen label="RallyFeedRow: newest drops in; game row">
          <View className="border-t border-line">
            {feed.map((row, idx) => (
              <RallyFeedRow key={`${feed.length}-${idx}`} {...row} />
            ))}
            <RallyFeedRow kind="game" call="11-5" text="Game 1 to Sen / Mehta" time="11:22 AM" />
          </View>
        </Specimen>
      </Grid>
    </Section>
  );
}

export function TablesSection({ onLayoutY }: SectionHook) {
  const [pressedMatch, setPressedMatch] = useState('');
  return (
    <Section id="tables" title="Standings and bracket" onLayoutY={onLayoutY}>
      <Grid cols={2}>
        <Specimen label="StandingsTable (green edge: qualifies; bold: your team)">
          <StandingsTable title="Group A, Men's doubles open" rows={standings} />
        </Specimen>
        <Specimen label="Standings with point difference">
          <StandingsTable title="Group B, Men's singles" rows={standings.map((r, i) => ({ ...r, pointDiff: 12 - i * 9 }))} />
        </Specimen>
        <Specimen label="Bracket (scrolls sideways)">
          <Bracket rounds={bracket} />
        </Specimen>
        <Specimen label={`Bracket, matches as links${pressedMatch ? `: ${pressedMatch}` : ''}`}>
          <Bracket rounds={bracket} onPressMatch={setPressedMatch} testID="catalogue-bracket-links" />
        </Specimen>
      </Grid>
    </Section>
  );
}

export function BoardSection({ onLayoutY }: SectionHook) {
  const [started, setStarted] = useState(false);
  const [flash, setFlash] = useState(0);
  const [actions, setActions] = useState('');
  return (
    <Section id="board" title="Court cards" intro="The organiser's board: live, free and problem courts. Start match turns the free court live and flashes it." onLayoutY={onLayoutY}>
      <View className="gap-2 lg:gap-3">
        <View className="flex-row gap-2 lg:gap-3">
          <View testID="cmp-court" className="min-w-0 flex-1">
            <CourtCard
              court={1}
              state="live"
              category="Men's doubles open, Quarter-final 1"
              referee="S. Ghosh"
              note="Stream on, 24 of 30 min"
              elapsed={0.8}
              score={{ a: 'Sen / Mehta', b: 'Rao / Nair', games: [{ a: 11, b: 5 }], points: { a: 6, b: 6 }, serving: 'a' }}
              onScore={() => setActions('Score, Court 1')}
              onManage={() => setActions('Manage, Court 1')}
            />
          </View>
          <CourtCard
            court={2}
            state="live"
            category="Women's doubles, Quarter-final 2"
            referee="P. Dutta"
            score={{ a: 'Kapoor / Bose', b: 'Shah / Iyer', points: { a: 7, b: 3 }, serving: 'a' }}
            onScore={() => setActions('Score, Court 2')}
            onManage={() => setActions('Manage, Court 2')}
          />
        </View>
        <View className="flex-row gap-2 lg:gap-3">
          <CourtCard
            court={3}
            state="problem"
            category="Men's singles, Group B"
            referee="A. Khan"
            refereeOnline={false}
            problem="Offline for 2 min, 3 rallies waiting"
            score={{ a: 'Das', b: 'Malhotra', points: { a: 12, b: 7 }, serving: 'b' }}
            onScore={() => setActions('Score, Court 3')}
            onManage={() => setActions('Manage, Court 3')}
          />
          {started ? (
            <CourtCard
              court={4}
              state="live"
              category="Mixed doubles 3.5, Group A"
              referee="R. Sarkar"
              note="Started 12:30 PM, call 0-0-2"
              score={{ a: 'Jain / Pillai', b: 'Qureshi / Gupta', points: { a: 0, b: 0 }, serving: 'a' }}
              flashKey={flash}
              onScore={() => setActions('Score, Court 4')}
              onManage={() => setStarted(false)}
            />
          ) : (
            <CourtCard
              court={4}
              state="free"
              category="Mixed doubles 3.5, Group A"
              referee="R. Sarkar"
              next={{ time: '12:30 PM', a: 'Jain / Pillai', b: 'Qureshi / Gupta' }}
              onStart={() => {
                setStarted(true);
                setFlash((k) => k + 1);
              }}
            />
          )}
        </View>
        <View className="flex-row gap-2 lg:gap-3">
          <CourtCard
            court={5}
            state="free"
            statusLabel="Called"
            statusTone="open"
            category="Mixed doubles 3.5, Group A"
            referee="T. Bose"
            note="Called at 12:10 PM"
            next={{ time: '12:30 PM', a: 'Jain / Pillai', b: 'Qureshi / Gupta' }}
            startLabel="Start"
            onStart={() => setActions('Start, Court 5')}
            onManage={() => setActions('Manage, Court 5')}
          />
          <CourtCard
            court={6}
            state="live"
            statusLabel="Awaiting confirm"
            category="Men's singles, Group B"
            referee="A. Paul"
            score={{ a: 'Das', b: 'Malhotra', points: { a: 15, b: 9 }, state: 'final', winner: 'a' }}
            onScore={() => setActions('Score, Court 6')}
            onManage={() => setActions('Manage, Court 6')}
          />
          <CourtCard court={7} state="free" category="Free, nothing scheduled" referee="M. Roy" />
        </View>
      </View>
      <Text variant="meta" tone="muted" className="mt-2">
        {actions ? `Last action: ${actions}` : 'Score and Manage report here; Manage on Court 4 resets it.'}
      </Text>
    </Section>
  );
}

export function RefereeSection({ onLayoutY }: SectionHook) {
  const [locked, setLocked] = useState(false);
  const [online, setOnline] = useState(true);
  return (
    <Section id="referee" title="Referee pieces" intro="Slide to confirm (drag, or focus it and press Enter), the offline strip and the connection pill." onLayoutY={onLayoutY}>
      <Grid cols={2}>
        <Specimen label="SlideToConfirm" slab>
          <View className="flex-row gap-2">
            <SlideToConfirm label="Slide to confirm result" lockedLabel="Result locked" locked={locked} onConfirm={() => setLocked(true)} testID="slide" />
          </View>
          {locked ? <Button label="Unlock (demo)" variant="slab" size="sm" className="mt-2" onPress={() => setLocked(false)} /> : null}
        </Specimen>
        <Specimen label="SlideToConfirm: Enter asks in a dialog (onKeyboardConfirm)" slab>
          <View className="flex-row gap-2">
            <SlideToConfirm label="Slide to confirm result" onConfirm={() => setLocked(true)} onKeyboardConfirm={() => setLocked(true)} />
          </View>
        </Specimen>
        <Specimen label="SlideToConfirm: disabled" slab>
          <View className="flex-row opacity-50">
            <SlideToConfirm label="Slide to confirm result" onConfirm={() => {}} disabled />
          </View>
        </Specimen>
        <Specimen label="Connection pill (tap to toggle) and offline strip" slab>
          <Wrap>
            <ConnectionPill online={online} onPress={() => setOnline((o) => !o)} accessibilityLabel={`Connection: ${online ? 'online' : 'offline'}. Tap to simulate the other state`} />
            <ConnectionPill online={false} label="Syncing" />
            <ConnectionPill online label="Synced" />
          </Wrap>
          <View className="-mx-3 mt-3">{online ? <OfflineStrip state="sent" count={2} /> : <OfflineStrip state="offline" count={2} />}</View>
        </Specimen>
        <Specimen label="UpdateBanner: a new version is ready (with Later, and without)">
          <View className="-mx-3 gap-3">
            <UpdateBanner onRefresh={() => {}} onDismiss={() => {}} testID="cmp-update" />
            <UpdateBanner onRefresh={() => {}} />
          </View>
        </Specimen>
      </Grid>
    </Section>
  );
}
