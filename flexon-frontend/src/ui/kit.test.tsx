import { fireEvent, screen } from '@testing-library/react-native';

import { kit } from '@/copy/en';
import { kitStyle } from '@/theme';
import { renderKit } from '@/test/render';

import { displayDate, fromTyped, toTyped } from './DateField';

import {
  AppBar,
  Avatar,
  Badge,
  Ball,
  Band,
  Bracket,
  Button,
  Checkbox,
  Chip,
  ChipRow,
  DateField,
  ConnectionPill,
  CountdownRing,
  CourtCard,
  CourtPerspective,
  CourtTopDown,
  Crest,
  Empty,
  Field,
  FormSquares,
  Hero,
  Icon,
  KV,
  LivePill,
  LiveStatus,
  MatchRow,
  MomentumStrip,
  OfflineStrip,
  OutlineNumeral,
  PhoneInput,
  ProgressBar,
  RallyFeedRow,
  Row,
  Scoreboard,
  ScoreLines,
  SectionHead,
  SideRail,
  StandingsTable,
  StatTile,
  Steps,
  StripCard,
  Switch,
  TabBar,
  Tabs,
  Tag,
  TextLink,
  Toast,
  UpdateBanner,
  TournamentTile,
  formatCountdown,
  formatIndianMobile,
  initialsOf,
  scoreSummary,
  type NavItem,
} from './index';

const teamA = { players: ['Aarav Sen', 'Kabir Mehta'], short: 'Sen / Mehta' };
const teamB = { players: ['Vikram Rao', 'Arjun Nair'], short: 'Rao / Nair' };
const nav: NavItem[] = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'matches', label: 'Matches', icon: 'grid', badge: 3, badgeLabel: '3 live' },
];

describe('controls', () => {
  it('Button: label, press, disabled, loading', async () => {
    const onPress = jest.fn();
    await renderKit(
      <>
        <Button label="Enter" onPress={onPress} />
        <Button label="Submit lineup" disabled onPress={onPress} />
        <Button label="Sending" loading />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Enter' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Submit lineup' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Sending' })).toBeBusy();
  });

  it('Button: slab toggle reports pressed', async () => {
    await renderKit(<Button label="Following" variant="slab" selected />);
    expect(screen.getByRole('button', { name: 'Following' }).props['aria-pressed']).toBe(true);
  });

  it('TextLink is a link', async () => {
    const onPress = jest.fn();
    await renderKit(<TextLink label="All matches" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('link', { name: 'All matches' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('Tag, LivePill, LiveStatus render their words', async () => {
    await renderKit(
      <>
        <Tag label="Entries open" tone="open" />
        <LivePill />
        <LiveStatus onSlab />
      </>,
    );
    expect(screen.getByText('Entries open')).toBeTruthy();
    expect(screen.getAllByText('Live')).toHaveLength(2);
  });

  it('Badge caps at 99+ and hides at 0', async () => {
    await renderKit(
      <>
        <Badge count={140} />
        <Badge count={0} testID="zero" />
      </>,
    );
    expect(screen.getByText('99+')).toBeTruthy();
    expect(screen.queryByTestId('zero')).toBeNull();
  });

  it('Chip toggles and announces pressed', async () => {
    const onPress = jest.fn();
    await renderKit(<Chip label="Doubles" selected onPress={onPress} tick />);
    const chip = screen.getByRole('button', { name: 'Doubles' });
    expect(chip.props['aria-pressed']).toBe(true);
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });

  it('Tabs select a tab', async () => {
    const onChange = jest.fn();
    await renderKit(
      <Tabs
        accessibilityLabel="Team"
        value="next"
        onChange={onChange}
        items={[
          { value: 'next', label: 'Next tie' },
          { value: 'squad', label: 'Squad' },
        ]}
      />,
    );
    expect(screen.getByRole('tab', { name: 'Next tie' })).toBeSelected();
    await fireEvent.press(screen.getByRole('tab', { name: 'Squad' }));
    expect(onChange).toHaveBeenCalledWith('squad');
  });

  it('Tabs: five tabs, every label whole, each selectable', async () => {
    const onChange = jest.fn();
    const items = ['Overview', 'Schedule', 'Standings', 'Bracket', 'Rules'].map((label) => ({ value: label.toLowerCase(), label }));
    await renderKit(<Tabs accessibilityLabel="Tournament" value="overview" onChange={onChange} items={items} />);
    for (const item of items) expect(screen.getByRole('tab', { name: item.label })).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Standings' }));
    expect(onChange).toHaveBeenCalledWith('standings');
  });

  it('ChipRow groups its chips under one name', async () => {
    await renderKit(
      <ChipRow accessibilityLabel="Category" testID="row">
        <Chip label="Open" selected onPress={() => {}} />
        <Chip label="3.5" onPress={() => {}} />
      </ChipRow>,
    );
    expect(screen.getByTestId('row').props.accessibilityLabel).toBe('Category');
    expect(screen.getByRole('button', { name: '3.5' })).toBeTruthy();
  });

  it('DateField writes dates in Indian order', async () => {
    expect(displayDate('2026-12-13')).toBe('13 Dec 2026');
    expect(displayDate('')).toBe('');
    expect(toTyped('2026-01-05')).toBe('05/01/2026');
    expect(fromTyped('5/1/2026')).toBe('2026-01-05');
    expect(fromTyped('31/02/2026')).toBeNull();
    expect(fromTyped('2026-01-05')).toBeNull();
    const onChange = jest.fn();
    await renderKit(<DateField label="Starts" value="2026-12-13" onChange={onChange} testID="d" />);
    expect(screen.getByDisplayValue('13/12/2026')).toBeTruthy();
    await fireEvent.changeText(screen.getByDisplayValue('13/12/2026'), '14/12/2026');
    expect(onChange).toHaveBeenCalledWith('2026-12-14');
  });

  it('Row: pressable with title and meta; read-only without action', async () => {
    const onPress = jest.fn();
    await renderKit(
      <>
        <Row icon="money" attention title="4 entries to review" meta="Entries tab" onPress={onPress} />
        <Row title="Read only" />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: '4 entries to review, Entries tab' }));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByText('Read only')).toBeTruthy();
  });

  it('Checkbox and Switch flip their value', async () => {
    const onCheck = jest.fn();
    const onSwitch = jest.fn();
    await renderKit(
      <>
        <Checkbox label="I agree" checked={false} onChange={onCheck} />
        <Switch label="Match alerts" value onChange={onSwitch} />
      </>,
    );
    await fireEvent.press(screen.getByRole('checkbox', { name: 'I agree' }));
    expect(onCheck).toHaveBeenCalledWith(true);
    await fireEvent.press(screen.getByRole('switch', { name: 'Match alerts' }));
    expect(onSwitch).toHaveBeenCalledWith(false);
  });

  it('Field announces its error', async () => {
    await renderKit(<Field label="Name" value="" onChangeText={() => {}} error="Add your name." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Add your name.');
    expect(screen.getByLabelText('Name').props['aria-invalid']).toBe(true);
  });

  it('PhoneInput keeps digits and shows +91 with Indian grouping', async () => {
    const onDigits = jest.fn();
    await renderKit(<PhoneInput label="Mobile" value="9830012345" onChangeDigits={onDigits} />);
    expect(screen.getByText('+91')).toBeTruthy();
    expect(screen.getByLabelText('Mobile').props.value).toBe('98300 12345');
    await fireEvent.changeText(screen.getByLabelText('Mobile'), '98300 1234567');
    expect(onDigits).toHaveBeenCalledWith('9830012345');
    expect(formatIndianMobile('98300')).toBe('98300');
  });

  it('Toast is a polite status with a real action', async () => {
    const onAction = jest.fn();
    await renderKit(<Toast message="Point removed" actionLabel="Undo" onAction={onAction} onDismiss={() => {}} testID="toast" />);
    expect(screen.getByTestId('toast').props.role).toBe('status');
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(onAction).toHaveBeenCalled();
  });

  it('Steps and ProgressBar expose progress', async () => {
    await renderKit(
      <>
        <Steps steps={[{ title: 'Opened' }, { title: 'Open now' }, { title: 'Closes' }]} current={1} />
        <ProgressBar value={50 / 80} label="50 of 80 places taken" />
      </>,
    );
    expect(screen.getByLabelText('Step 2 of 3')).toBeTruthy();
    expect(screen.getByRole('progressbar').props['aria-valuenow']).toBe(63);
  });

  it('Empty shows its message and action', async () => {
    const onAction = jest.fn();
    await renderKit(<Empty message="Nothing here yet." actionLabel="Clear filters" onAction={onAction} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onAction).toHaveBeenCalled();
  });
});

describe('data and people', () => {
  it('KV, StatTile, Avatar, FormSquares, Crest', async () => {
    await renderKit(
      <>
        <KV items={[{ label: 'Played', value: 19, unit: 'of 42' }, { label: 'On court', value: 3, rolling: true }]} />
        <StatTile label="Flexon rating" value="4.21" highlight />
        <Avatar name="Aarav Sen" />
        <FormSquares results={['W', 'L']} accessibilityLabel="Form: won, lost" />
        <Crest initials="SL" name="Salt Lake Smashers" />
      </>,
    );
    expect(screen.getByLabelText('Played: 19 of 42')).toBeTruthy();
    expect(screen.getByLabelText('Flexon rating: 4.21')).toBeTruthy();
    expect(screen.getByText('AS')).toBeTruthy();
    expect(screen.getByLabelText('Form: won, lost')).toBeTruthy();
    expect(screen.getByLabelText('Salt Lake Smashers')).toBeTruthy();
    expect(initialsOf('S. Mukherjee')).toBe('SM');
  });

  it('CountdownRing shows m:ss and is a timer', async () => {
    await renderKit(<CountdownRing secondsLeft={1122} totalSeconds={1800} caption="left to submit" accessibilityLabel="Time left" />);
    expect(screen.getByText('18:42')).toBeTruthy();
    expect(formatCountdown(65)).toBe('1:05');
    expect(formatCountdown(-3)).toBe('0:00');
  });

  it('StandingsTable and Bracket', async () => {
    await renderKit(
      <>
        <StandingsTable title="Group A" rows={[{ rank: 1, team: 'Sen / Mehta', played: 3, won: 3, lost: 0, pointDiff: 5, points: 6, qualifies: true }]} />
        <Bracket rounds={[{ name: 'Final', matches: [{ id: 'f', a: null, b: { name: 'Kapoor / Bose' }, when: '11:00 AM' }] }]} />
      </>,
    );
    expect(screen.getByLabelText('1. Sen / Mehta, Qualifies')).toBeTruthy();
    expect(screen.getByText('+5')).toBeTruthy();
    expect(screen.getByText('To be decided')).toBeTruthy();
  });
});

describe('navigation', () => {
  it('AppBar variants: Play with bell and Log in; organiser with name', async () => {
    const onLogin = jest.fn();
    const onBell = jest.fn();
    await renderKit(
      <>
        <AppBar variant="play" unread={2} onLogin={onLogin} onBell={onBell} />
        <AppBar variant="organiser" user={{ name: 'S. Mukherjee' }} />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
    expect(onLogin).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Alerts, 2 unread' }));
    expect(onBell).toHaveBeenCalled();
    expect(screen.getByText('Organiser')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Account, S. Mukherjee' })).toBeTruthy();
  });

  it('TabBar and SideRail switch destinations and speak badges', async () => {
    const onChange = jest.fn();
    await renderKit(
      <>
        <TabBar items={nav} activeKey="home" onChange={onChange} />
        <SideRail items={nav} activeKey="home" onChange={onChange} footer="Kolkata Open 2026" />
      </>,
    );
    await fireEvent.press(screen.getByRole('tab', { name: 'Matches, 3 live' }));
    expect(onChange).toHaveBeenCalledWith('matches');
    await fireEvent.press(screen.getByRole('link', { name: 'Matches, 3 live' }));
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('TabBar marks no tab on a view that is not a tab', async () => {
    await renderKit(
      <>
        <TabBar items={nav} activeKey="home" onChange={() => {}} testID="on" />
        <TabBar items={nav} activeKey="" onChange={() => {}} testID="off" />
      </>,
    );
    expect(screen.getByTestId('on-indicator')).toBeTruthy();
    expect(screen.queryByTestId('off-indicator')).toBeNull();
    expect(screen.getAllByRole('tab', { selected: true })).toHaveLength(1);
  });

  it('SectionHead and Band', async () => {
    await renderKit(
      <Band>
        <SectionHead title="On court now" onSlab />
      </Band>,
    );
    expect(screen.getByRole('heading', { name: 'On court now' })).toBeTruthy();
  });
});

describe('graphics', () => {
  it('renders the ball, courts, icons and numerals', async () => {
    await renderKit(
      <>
        <Ball size={40} accessibilityLabel="Pickleball" />
        <CourtTopDown testID="court" />
        <CourtTopDown crop="close" pillar="venues" motif="venues" />
        <CourtPerspective fit="tile" ball={{ x: 9, d: 11 }} testID="persp" />
        <Icon name="bell" />
        <OutlineNumeral value={2} />
      </>,
    );
    expect(screen.getByLabelText('Pickleball')).toBeTruthy();
    expect(screen.getByTestId('court')).toBeTruthy();
    expect(screen.getByTestId('persp')).toBeTruthy();
  });
});

describe('match pieces', () => {
  const score = { a: 'Sen / Mehta', b: 'Rao / Nair', games: [{ a: 11, b: 5 }], points: { a: 6, b: 6 }, serving: 'a' as const };

  it('ScoreLines: spoken summary and the serving dot on the right line', async () => {
    await renderKit(<ScoreLines {...score} testID="sc" />);
    expect(screen.getByLabelText('Sen / Mehta 6, Rao / Nair 6. Sen / Mehta serving')).toBeTruthy();
    expect(screen.getByTestId('sc-serve-a')).toBeTruthy();
    expect(scoreSummary({ ...score, state: 'final', winner: 'a', points: { a: 2, b: 0 } })).toBe('Final. Sen / Mehta 2, Rao / Nair 0');
  });

  it('ScoreLines: next match shows the time, no dot', async () => {
    await renderKit(<ScoreLines a="Jain / Pillai" b="Qureshi / Gupta" state="next" nextTime="12:30 PM" testID="nx" />);
    expect(screen.getByText('12:30 PM')).toBeTruthy();
    expect(screen.queryByTestId('nx-serve-a')).toBeNull();
  });

  it('StripCard and MatchRow open the match', async () => {
    const onPress = jest.fn();
    await renderKit(
      <>
        <StripCard {...score} court={1} category="Men's doubles open" footer="Game 2. Sen / Mehta serving" onPress={onPress} />
        <MatchRow {...score} court={1} category="Men's doubles open, Quarter-final 1" onPress={onPress} />
      </>,
    );
    const links = screen.getAllByRole('link');
    await fireEvent.press(links[0]!);
    await fireEvent.press(links[1]!);
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('Scoreboard: points, call, serving ball, game point flag, result line', async () => {
    await renderKit(
      <Scoreboard
        a={teamA}
        b={teamB}
        games={[{ a: 11, b: 5 }]}
        points={{ a: 10, b: 6 }}
        serving="a"
        server={1}
        call="10-6-1"
        status="Game 2. Sen / Mehta serving, first server"
        gamePoint="a"
        matchPoint
        result="Game 1 to Sen / Mehta, 11-5"
        testID="sb"
      />,
    );
    expect(screen.getByLabelText('10')).toBeTruthy();
    expect(screen.getByLabelText('10-6-1')).toBeTruthy();
    expect(screen.getByTestId('sb-serve-a')).toBeTruthy();
    expect(screen.getByText('Match point')).toBeTruthy();
    expect(screen.getByText('Game 1 to Sen / Mehta, 11-5')).toBeTruthy();
    expect(screen.getByRole('status')).toHaveTextContent('Sen / Mehta 10, Rao / Nair 6. Game 2. Sen / Mehta serving, first server');
  });

  it('Scoreboard: final hides the serving ball and the flag', async () => {
    await renderKit(
      <Scoreboard a={teamA} b={teamB} games={[{ a: 11, b: 5 }, { a: 11, b: 6 }]} points={{ a: 2, b: 0 }} serving={null} call="2-0" status="Final" winner="a" gamePoint={null} testID="sbf" />,
    );
    expect(screen.queryByTestId('sbf-serve-a')).toBeNull();
    expect(screen.queryByText('Game point')).toBeNull();
  });

  it('MomentumStrip and RallyFeedRow', async () => {
    await renderKit(
      <>
        <MomentumStrip rallies={[{ winner: 'a', point: true }, { winner: 'b', point: false }]} a="Sen / Mehta" b="Rao / Nair" />
        <RallyFeedRow call="6-6-2" text="Rally to Rao / Nair." outcome="Second server" time="11:34 AM" isNew />
        <RallyFeedRow kind="game" call="11-5" text="Game 1 to Sen / Mehta" time="11:22 AM" />
      </>,
    );
    expect(screen.getByRole('img', { name: /Sen \/ Mehta won 1 rallies and 1 points/ })).toBeTruthy();
    expect(screen.getByLabelText('6-6-2. Rally to Rao / Nair. Second server. 11:34 AM')).toBeTruthy();
  });

  it('CourtCard: live actions, free start, problem in words', async () => {
    const onScore = jest.fn();
    const onStart = jest.fn();
    await renderKit(
      <>
        <CourtCard court={1} state="live" category="Men's doubles open" referee="S. Ghosh" score={score} onScore={onScore} onManage={() => {}} />
        <CourtCard court={3} state="problem" category="Men's singles" referee="A. Khan" refereeOnline={false} problem="Offline for 2 min" score={score} />
        <CourtCard court={4} state="free" category="Mixed doubles 3.5" referee="R. Sarkar" next={{ time: '12:30 PM', a: 'Jain / Pillai', b: 'Qureshi / Gupta' }} onStart={onStart} />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Score, Court 1' }));
    expect(onScore).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Start match, Court 4' }));
    expect(onStart).toHaveBeenCalled();
    expect(screen.getByText('Offline for 2 min')).toBeTruthy();
  });

  it('TournamentTile: stamp, places and its action', async () => {
    const onEnter = jest.fn();
    await renderKit(
      <TournamentTile
        name="Diwali Doubles Bash 2026"
        meta="24 to 25 Oct, Flexon Arena, Salt Lake"
        status={{ label: 'Entries open', tone: 'open' }}
        stamp={{ day: '24', month: 'Oct' }}
        places={0.625}
        placesLabel="50 of 80 places taken"
        cta={{ label: 'Enter, ₹1,400 per pair', onPress: onEnter }}
      />,
    );
    expect(screen.getByRole('link', { name: /Diwali Doubles Bash 2026. Entries open. 24 Oct/ })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Enter, ₹1,400 per pair' }));
    expect(onEnter).toHaveBeenCalled();
  });

  it('Hero: one heading, Live pill, both pills act', async () => {
    const primary = jest.fn();
    await renderKit(
      <Hero
        lines={['Kolkata', 'Open']}
        title="Kolkata Open 2026"
        kicker="Day 3 of 4"
        body="Follow every rally."
        primary={{ label: 'Live matches', onPress: primary }}
        secondary={{ label: 'Tournament page', onPress: () => {} }}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Kolkata Open 2026' })).toBeTruthy();
    // The court hero's pill says Live; the photo hero's status says Live now.
    expect(screen.getByText(kitStyle.hero === 'photo' ? kit.hero.liveNow : 'Live')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Live matches' }));
    expect(primary).toHaveBeenCalled();
  });

  it('Hero: a static live link when a match is live, none otherwise', async () => {
    const open = jest.fn();
    const props = { lines: ['Kolkata', 'Open'] as const, title: 'Kolkata Open 2026', kicker: 'Day 3 of 4', body: 'Follow every rally.', primary: { label: 'Live matches', onPress: () => {} } };
    await renderKit(<Hero {...props} liveLink={{ label: 'Court 1, live', onPress: open }} testID="h" />);
    await fireEvent.press(screen.getByRole('link', { name: 'Court 1, live' }));
    expect(open).toHaveBeenCalled();
    await renderKit(<Hero {...props} testID="h2" />);
    expect(screen.queryByRole('link', { name: 'Court 1, live' })).toBeNull();
  });

  it('UpdateBanner: Refresh and Later act', async () => {
    const refresh = jest.fn();
    const later = jest.fn();
    await renderKit(<UpdateBanner onRefresh={refresh} onDismiss={later} />);
    expect(screen.getByText('New version available.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Refresh' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Later' }));
    expect(refresh).toHaveBeenCalled();
    expect(later).toHaveBeenCalled();
  });

  it('OfflineStrip and ConnectionPill', async () => {
    await renderKit(
      <>
        <OfflineStrip state="offline" count={2} />
        <ConnectionPill online={false} />
      </>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Offline. 2 rallies saved on this phone. They send when the signal is back.');
    expect(screen.getByText('Offline')).toBeTruthy();
  });
});
