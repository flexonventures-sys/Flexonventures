import { useState } from 'react';
import { View } from 'react-native';

import {
  Badge,
  Button,
  Checkbox,
  Chip,
  ChipRow,
  DateField,
  Empty,
  Field,
  LivePill,
  LiveStatus,
  OtpInput,
  PhoneInput,
  ProgressBar,
  QrCode,
  Row,
  Seg,
  Select,
  Sheet,
  Steps,
  Switch,
  Tabs,
  Tag,
  Text,
  TextLink,
  Toast,
} from '@/ui';

import { Grid, Section, Specimen, Wrap } from '../parts';

type SectionHook = { onLayoutY: (id: string, y: number) => void };

const variants = ['primary', 'secondary', 'outline', 'ghost', 'yellow', 'danger'] as const;

export function ButtonsSection({ onLayoutY }: SectionHook) {
  const [count, setCount] = useState(0);
  const [following, setFollowing] = useState(false);
  return (
    <Section id="buttons" title="Buttons" intro="Pills for every control. 48 px, 44 px small, 56 px large; disabled at 38%." onLayoutY={onLayoutY}>
      <Grid>
        <Specimen label="Variants (press any: it counts)">
          <Wrap>
            {variants.map((v) => (
              <Button key={v} label={v} variant={v} onPress={() => setCount((c) => c + 1)} />
            ))}
          </Wrap>
          <Text variant="meta" tone="muted" className="mt-2" numeric>{`Pressed ${count} times`}</Text>
        </Specimen>
        <Specimen label="On the blue hero" slab>
          <View className="bg-court-deep p-3">
            <Wrap>
              <Button label="Live matches" variant="on-blue" />
              <Button label="Tournament page" variant="outline-light" />
            </Wrap>
          </View>
        </Specimen>
        <Specimen label="On the slab: Follow toggles to Following" slab>
          <Wrap>
            <Button
              label={following ? 'Following' : 'Follow'}
              icon={following ? 'tick' : 'bell'}
              variant="slab"
              size="sm"
              selected={following}
              onPress={() => setFollowing((f) => !f)}
            />
            <Button label="Kolkata Open 2026" variant="slab" size="sm" />
          </Wrap>
        </Specimen>
        <Specimen label="Sizes and icons">
          <Wrap>
            <Button label="Small" size="sm" />
            <Button label="Medium" icon="arrow" />
            <Button label="Large" size="lg" variant="yellow" />
          </Wrap>
        </Specimen>
        <Specimen label="Pressed (held), disabled, loading">
          <Wrap>
            <View style={{ transform: [{ scale: 0.97 }] }}>
              <Button label="Pressed" />
            </View>
            <Button label="Submit lineup" disabled />
            <Button label="Sending" loading />
            <Button label="Sending" variant="yellow" loading />
          </Wrap>
        </Specimen>
        <Specimen label="Full width and long text">
          <View className="gap-2">
            <Button label="Enter, ₹1,400 per pair" fullWidth size="sm" />
            <Button label="Organiser, referee or team owner? Log in here and see your view" variant="outline" fullWidth />
          </View>
        </Specimen>
        <Specimen label="Text link">
          <Wrap>
            <TextLink label="All matches" />
            <View className="bg-slab px-3">
              <TextLink label="See all" tone="on-slab" />
            </View>
          </Wrap>
        </Specimen>
      </Grid>
    </Section>
  );
}

export function TagsSection({ onLayoutY }: SectionHook) {
  return (
    <Section id="tags" title="Tags, live and badges" onLayoutY={onLayoutY}>
      <Grid>
        <Specimen label="Tag tones">
          <Wrap>
            <Tag label="Entries open" tone="open" />
            <Tag label="League" tone="white" />
            <Tag label="Submitted 2:44 PM" tone="ok" icon="tick" />
            <Tag label="Free" tone="line" />
            <Tag label="JUN 2026" tone="line" />
            <Tag label="Waitlist" />
            <Tag label="Court 1 live on YouTube" tone="dark" />
          </Wrap>
        </Specimen>
        <Specimen label="Live pill and live status">
          <Wrap>
            <LivePill />
            <LivePill label="Live now" />
            <LiveStatus />
          </Wrap>
        </Specimen>
        <Specimen label="Live on the slab" slab>
          <Wrap>
            <LiveStatus onSlab />
            <LivePill />
          </Wrap>
        </Specimen>
        <Specimen label="Badges: 2, 12, over 99, none at 0">
          <Wrap>
            <Badge count={2} accessibilityLabel="2 unread" />
            <Badge count={12} />
            <Badge count={140} />
            <Badge count={3} size="md" accessibilityLabel="3 items" />
            <Badge count={0} />
          </Wrap>
        </Specimen>
        <Specimen label="Long text">
          <Tag label="Entries close tonight at 11:59 PM, last 4 places" tone="open" />
        </Specimen>
      </Grid>
    </Section>
  );
}

export function ChoiceSection({ onLayoutY }: SectionHook) {
  const [fmt, setFmt] = useState('All');
  const [picks, setPicks] = useState<string[]>(['Aarav Sen']);
  const [seg, setSeg] = useState<'live' | 'upcoming'>('live');
  const [who, setWho] = useState<'men' | 'women' | 'mixed' | 'open'>('mixed');
  const [tab, setTab] = useState<'next' | 'squad' | 'fixtures' | 'payments'>('next');
  const [slabTab, setSlabTab] = useState<'live' | 'scorecard'>('live');
  const [longTab, setLongTab] = useState<'overview' | 'schedule' | 'standings' | 'bracket' | 'rules'>('overview');
  return (
    <Section id="choice" title="Chips, segments and tabs" onLayoutY={onLayoutY}>
      <Grid>
        <Specimen label="Filter chips (one selected)">
          <Wrap>
            {['All', 'Singles', 'Doubles', 'League'].map((x) => (
              <Chip key={x} label={x} selected={x === fmt} onPress={() => setFmt(x)} />
            ))}
          </Wrap>
        </Specimen>
        <Specimen label="Lineup chips (tick pops in)">
          <Wrap>
            {['Aarav Sen', 'Kabir Mehta', 'Aditya Jain'].map((x) => (
              <Chip
                key={x}
                label={x}
                tick
                selected={picks.includes(x)}
                onPress={() => setPicks((p) => (p.includes(x) ? p.filter((y) => y !== x) : [...p, x]))}
              />
            ))}
          </Wrap>
        </Specimen>
        <Specimen label="Disabled and coming soon">
          <Wrap>
            <Chip label="Padel" note="Coming soon" disabled />
            <Chip label="Full" disabled selected />
          </Wrap>
        </Specimen>
        <Specimen label="Seg: thumb slides">
          <Seg
            accessibilityLabel="Show matches"
            value={seg}
            onChange={setSeg}
            options={[
              { value: 'live', label: 'Live (3)' },
              { value: 'upcoming', label: 'Upcoming (4)' },
            ]}
          />
        </Specimen>
        <Specimen label="Seg: a long label wraps at a word, never cut off">
          <Seg
            accessibilityLabel="Who may enter"
            value={who}
            onChange={setWho}
            options={[
              { value: 'men', label: 'Men' },
              { value: 'women', label: 'Women' },
              { value: 'mixed', label: 'Mixed pair' },
              { value: 'open', label: 'Open' },
            ]}
          />
        </Specimen>
        <Specimen label="ChipRow: one scrolling row, edge fade while more is hidden">
          <ChipRow accessibilityLabel="Category" testID="cmp-chiprow">
            {["Men's doubles open", "Women's doubles open", 'Mixed doubles 3.5', 'Mixed doubles 3.0', "Men's singles open"].map((c) => (
              <Chip key={c} label={c} selected={c === fmt} onPress={() => setFmt(c)} />
            ))}
          </ChipRow>
        </Specimen>
        <Specimen label="Tabs: underline slides">
          <Tabs
            accessibilityLabel="Team"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'next', label: 'Next tie' },
              { value: 'squad', label: 'Squad' },
              { value: 'fixtures', label: 'Fixtures' },
              { value: 'payments', label: 'Payments' },
            ]}
          />
        </Specimen>
        <Specimen label="Tabs: five long labels, scroll sideways with an edge fade below md">
          <Tabs
            accessibilityLabel="Tournament"
            value={longTab}
            onChange={setLongTab}
            items={[
              { value: 'overview', label: 'Overview' },
              { value: 'schedule', label: 'Schedule' },
              { value: 'standings', label: 'Standings' },
              { value: 'bracket', label: 'Bracket' },
              { value: 'rules', label: 'Rules' },
            ]}
            testID="cmp-tabs-long"
          />
        </Specimen>
        <Specimen label="Tabs on the slab" slab>
          <Tabs
            accessibilityLabel="Match"
            onSlab
            value={slabTab}
            onChange={setSlabTab}
            items={[
              { value: 'live', label: 'Live' },
              { value: 'scorecard', label: 'Scorecard' },
            ]}
          />
        </Specimen>
      </Grid>
    </Section>
  );
}

export function RowsSection({ onLayoutY }: SectionHook) {
  const [seen, setSeen] = useState(0);
  return (
    <Section id="rows" title="Rows and empty states" onLayoutY={onLayoutY}>
      <Grid cols={2}>
        <Specimen label="Rows: attention, default, no action, long text">
          <View className="border-t border-line">
            <Row icon="money" attention title="4 entries to review" meta="Entries tab" onPress={() => setSeen((s) => s + 1)} />
            <Row icon="nowifi" attention title="Referee on Court 3 offline for 2 minutes" meta="A. Khan, 3 rallies waiting on the phone" onPress={() => setSeen((s) => s + 1)} />
            <Row icon="users" title="Salt Lake Smashers lineup submitted, 2:44 PM" meta="Flexon Team League 2026" onPress={() => setSeen((s) => s + 1)} />
            <Row icon="info" title="Read only row" meta="No chevron without an action" />
            <Row
              icon="cal"
              title="Quarter-final 3 moved to 3:00 PM on Court 2 because the referee asked for a longer break between matches"
              meta="S. Mukherjee, 12:05 PM"
              onPress={() => setSeen((s) => s + 1)}
            />
          </View>
          <Text variant="meta" tone="muted" className="mt-2" numeric>{`Opened ${seen} rows`}</Text>
        </Specimen>
        <Specimen label="Empty, with and without an action">
          <View className="gap-3">
            <Empty message="Follow a match or a tournament and it stays pinned here." />
            <Empty icon="cup" message="No tournaments match these filters." actionLabel="Clear filters" onAction={() => setSeen(0)} />
          </View>
        </Specimen>
      </Grid>
    </Section>
  );
}

export function FormsSection({ onLayoutY }: SectionHook) {
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('98300');
  const [otp4, setOtp4] = useState('');
  const [otp6, setOtp6] = useState('4821');
  const [done, setDone] = useState('');
  const [login, setLogin] = useState('');
  const [loginDone, setLoginDone] = useState('');
  const [about, setAbout] = useState<'builds' | 'events' | 'venues' | null>(null);
  const [agree, setAgree] = useState(false);
  const [alerts, setAlerts] = useState(true);
  const [date, setDate] = useState('2026-12-13');
  return (
    <Section id="forms" title="Forms" intro="Square fields, 1.5 px outline, 16 px text. Errors sit under the field and are announced." onLayoutY={onLayoutY}>
      <Grid>
        <Specimen label="Field: empty, hint">
          <Field label="Name" value={name} onChangeText={setName} autoComplete="name" hint="As on your ID" />
        </Specimen>
        <Specimen label="Field: error">
          <Field label="Name" value="" onChangeText={() => {}} error="Add your name so Flexon knows who to call." />
        </Specimen>
        <Specimen label="PhoneInput (+91 block)">
          <PhoneInput label="Mobile" value={mobile} onChangeDigits={setMobile} hint="We send a 6-digit code" />
        </Specimen>
        <Specimen label="PhoneInput: error">
          <PhoneInput label="Mobile" value="98300" onChangeDigits={() => {}} error="Enter a 10-digit mobile number, for example 98300 12345." />
        </Specimen>
        <Specimen label="OtpInput: 4 digits (referee PIN)">
          <OtpInput label="Court PIN" digits={4} value={otp4} onChange={setOtp4} onComplete={(c) => setDone(`PIN ${c} complete`)} hint={done || 'Paste works too'} testID="catalogue-pin" />
        </Specimen>
        <Specimen label="OtpInput: 6-digit login code (Paste control, WebOTP where the browser has it)">
          <OtpInput label="Login code" value={login} onChange={setLogin} onComplete={(c) => setLoginDone(`Code ${c} submitted`)} hint={loginDone || 'Paste, or let the browser fill it from the SMS'} testID="catalogue-login-code" />
        </Specimen>
        <Specimen label="OtpInput: 6 digits, error">
          <OtpInput label="Code" value={otp6} onChange={setOtp6} webOtp={false} error="That code is not right. 2 tries left." />
        </Specimen>
        <Specimen label="Field: multiline, and on the slab" slab>
          <Field label="Message" value="" onChangeText={() => {}} multiline onSlab placeholder="Tell Flexon what you need" />
        </Specimen>
        <Specimen label="Select (opens a sheet)">
          <Select
            label="About"
            value={about}
            onChange={setAbout}
            options={[
              { value: 'builds', label: 'Builds' },
              { value: 'events', label: 'Events' },
              { value: 'venues', label: 'Venues' },
            ]}
          />
        </Specimen>
        <Specimen label="Select: error">
          <Select label="Category" value={null} onChange={() => {}} error="Choose a category." options={[{ value: 'md', label: "Men's doubles" }]} />
        </Specimen>
        <Specimen label="Checkbox: off, on, error, disabled">
          <View>
            <Checkbox label="I agree to the tournament rules" checked={agree} onChange={setAgree} />
            <Checkbox label="Partner confirmed" checked onChange={() => {}} detail="Ananya Bose, 2:10 PM" />
            <Checkbox label="I agree to the refund policy" checked={false} onChange={() => {}} error="Tick this to continue." />
            <Checkbox label="Select Pooja Gupta and Kavya Pillai" hideLabel checked={agree} onChange={setAgree} />
            <Checkbox label="Mixed doubles (full)" checked={false} onChange={() => {}} disabled />
          </View>
        </Specimen>
        <Specimen label="DateField: value, hint">
          <DateField label="Starts" value={date} onChange={setDate} hint="The first day of play" />
        </Specimen>
        <Specimen label="DateField: empty, error">
          <DateField label="Entries close" value="" onChange={() => {}} error="Entries must close after they open." />
        </Specimen>
        <Specimen label="QrCode (always dark on white)">
          <QrCode value="https://flexon.example/play/enter/diwali" accessibilityLabel="QR code for the entry link" size={152} />
        </Specimen>
        <Specimen label="Switch: on, off, disabled">
          <View>
            <Switch label="Match alerts" detail="Point by point for matches you follow" value={alerts} onChange={setAlerts} />
            <Switch label="Email receipts" value={false} onChange={() => {}} disabled />
          </View>
        </Specimen>
      </Grid>
    </Section>
  );
}

export function OverlaySection({ onLayoutY }: SectionHook) {
  const [sheet, setSheet] = useState<'none' | 'auto' | 'dialog'>('none');
  const [toasts, setToasts] = useState(['ok', 'default', 'live']);
  const [undone, setUndone] = useState(false);
  return (
    <Section id="overlays" title="Sheets and toasts" intro="Bottom sheet on phones; side panel or dialog from lg. Toasts confirm what already happened." onLayoutY={onLayoutY}>
      <Grid>
        <Specimen label="Sheet">
          <Wrap>
            <Button label="Open sheet" onPress={() => setSheet('auto')} testID="open-sheet" />
            <Button label="Open dialog" variant="outline" onPress={() => setSheet('dialog')} />
          </Wrap>
          <Sheet
            visible={sheet !== 'none'}
            variant={sheet === 'dialog' ? 'dialog' : 'auto'}
            onClose={() => setSheet('none')}
            title="Move match"
            footer={<Button label="Move to 3:00 PM, Court 2" fullWidth onPress={() => setSheet('none')} />}
          >
            <Text variant="body" className="mb-4">
              Quarter-final 3, Banerjee / Malhotra v Das / Jain. Both teams and the referee are told.
            </Text>
            <Field label="New time" value="3:00 PM" onChangeText={() => {}} />
          </Sheet>
        </Specimen>
        <Specimen label="Toasts (dismiss them)">
          <View className="items-start gap-2">
            {toasts.includes('ok') ? (
              <Toast tone="ok" message="Lineup submitted at 2:44 PM" onDismiss={() => setToasts((t) => t.filter((x) => x !== 'ok'))} />
            ) : null}
            {toasts.includes('default') ? (
              <Toast
                message={undone ? 'Point restored' : 'Point to Sen / Mehta removed'}
                actionLabel={undone ? undefined : 'Undo'}
                onAction={() => setUndone(true)}
                onDismiss={() => setToasts((t) => t.filter((x) => x !== 'default'))}
              />
            ) : null}
            {toasts.includes('live') ? <Toast tone="live" message="Could not save. Check the signal and try again." /> : null}
            {toasts.length < 3 ? <Button label="Show toasts again" size="sm" variant="outline" onPress={() => setToasts(['ok', 'default', 'live'])} /> : null}
          </View>
        </Specimen>
      </Grid>
    </Section>
  );
}

export function ProgressSection({ onLayoutY }: SectionHook) {
  const [step, setStep] = useState(1);
  const steps = [
    { title: 'Opened', detail: '2:30 PM' },
    { title: 'Open now', detail: 'You can submit or change' },
    { title: 'Closes', detail: '3:00 PM, the lineup then stands' },
  ];
  return (
    <Section id="progress" title="Steps and progress" onLayoutY={onLayoutY}>
      <Grid>
        <Specimen label="Steps (tap to advance)">
          <Steps steps={steps} current={step} />
          <View className="mt-3 flex-row gap-2">
            <Button label="Back" size="sm" variant="outline" onPress={() => setStep((s) => Math.max(0, s - 1))} />
            <Button label="Next" size="sm" onPress={() => setStep((s) => Math.min(3, s + 1))} />
          </View>
        </Specimen>
        <Specimen label="Steps on the slab" slab>
          <Steps steps={steps} current={1} onSlab />
        </Specimen>
        <Specimen label="Steps: all done">
          <Steps steps={steps} current={3} />
        </Specimen>
        <Specimen label="Steps: six steps, bars only below 768 px, titles from 768">
          <Steps steps={['Type', 'Details', 'Categories', 'Format and scoring', 'Registration form', 'Review'].map((title) => ({ title }))} current={2} />
        </Specimen>
        <Specimen label="ProgressBar: places">
          <ProgressBar value={50 / 80} label="50 of 80 places taken, closes 18 Oct" />
        </Specimen>
        <Specimen label="ProgressBar: empty, full, green">
          <View className="gap-4">
            <ProgressBar value={0} label="0 of 80 places taken" />
            <ProgressBar value={1} label="Full. 6 on the waitlist" />
            <ProgressBar value={0.75} tone="ok" label="₹42,000 of ₹56,000 collected" />
          </View>
        </Specimen>
      </Grid>
    </Section>
  );
}
