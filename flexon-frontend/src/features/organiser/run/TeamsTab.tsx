/**
 * Teams tab for leagues (ORG-033 to ORG-036): each team with its owner, mobile and access switch; Add team;
 * Assign owner with a WhatsApp invite; and any team's name, squad and players.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiInfiniteQuery, useApiMutation } from '@/api/hooks';
import { TIER_IDS, leagueTiers, type Tier } from '@/contract';
import { leagueUi, squadIssueLine } from '@/copy/league';
import { run } from '@/copy/organiser-run';
import { Button, Crest, Empty, Field, PhoneInput, PressScale, Seg, Sheet, Switch, Tag, Text } from '@/ui';

import { useFormErrors } from '../errors';
import { Failed, Loading, Note, TabHead, mobileOf, phoneText, reasonOf, useAll, useNotice, useTournament, type TeamView } from './shared';

type Show = (message: string, tone?: 'ok' | 'live') => void;
/** Production: what the league asks of squads, so the console shows category and veteran controls only when they matter. */
type SquadNeeds = { tiers: { id: Tier; name: string }[]; veterans: boolean; veteranAge: number | null };
const tierNameIn = (needs: SquadNeeds) => (id: string) => needs.tiers.find((t) => t.id === id)?.name ?? id;
/** The category picker: the league's categories by name, then none. */
const tierChoices = (needs: SquadNeeds) => [...needs.tiers.map((t) => ({ value: t.id, label: t.name })), { value: 'none' as const, label: leagueUi.noTier }];

function TeamRow({ team, onOpen, onAssign, show, needs }: { team: TeamView; onOpen: () => void; onAssign: () => void; show: Show; needs: SquadNeeds }) {
  const access = useApiMutation('teams', 'setAccess');
  const toggle = (isAccessOn: boolean) =>
    access.mutate(
      { teamId: team.id, isAccessOn },
      { onSuccess: (t) => show(t.isAccessOn ? run.teams.restored(t.name) : run.teams.paused(t.name)), onError: (e) => show(reasonOf(e), 'live') },
    );
  return (
    <View testID={`team-${team.id}`} role="listitem" className="min-h-[72px] flex-row items-center gap-3 border-b border-line-soft py-2.5">
      <PressScale role="button" accessibilityLabel={run.teams.open(team.name)} onPress={onOpen} scaleTo={0.98} className="min-h-touch min-w-0 flex-1 flex-row items-center gap-3" testID={`team-open-${team.id}`}>
        <Crest initials={team.crest.initials} name={team.name} tone={team.crest.tone === 'ball' ? 'ball' : 'white'} />
        <View className="min-w-0 flex-1">
          <Text variant="body-strong" numberOfLines={1} testID={`team-name-${team.id}`}>
            {team.name}
          </Text>
          <Text variant="body-sm" tone="muted" className="text-[13px]" numeric testID={`team-owner-${team.id}`}>
            {team.owner ? run.teams.owner(team.owner.name, phoneText(team.owner.mobile)) : run.teams.noOwner}
          </Text>
          {team.squadIssues && team.squadIssues.length > 0 ? (
            <Text variant="meta" tone="muted" numberOfLines={1} testID={`team-issues-${team.id}`}>
              {team.squadIssues.map((issue) => squadIssueLine(issue, tierNameIn(needs))).join(' · ')}
            </Text>
          ) : null}
        </View>
      </PressScale>
      {team.owner ? (
        <View className="w-[116px]">
          <Switch label={run.teams.access} value={team.isAccessOn} onChange={toggle} disabled={access.isPending} testID={`team-access-${team.id}`} />
        </View>
      ) : (
        <Button label={run.teams.assign} size="sm" variant="primary" onPress={onAssign} testID={`team-assign-${team.id}`} />
      )}
    </View>
  );
}

function AddTeamSheet({ tournamentId, onClose, show }: { tournamentId: string; onClose: () => void; show: Show }) {
  const [name, setName] = useState('');
  const [errors, setErrors, clearError] = useFormErrors<'name'>();
  const create = useApiMutation('teams', 'create');
  const setError = (message?: string) => setErrors(message ? { name: message } : {});
  const submit = () => {
    if (name.trim().length < 2) return setError(run.addTeam.nameNeeded);
    create.mutate(
      { tournamentId, name: name.trim(), owner: null },
      {
        onSuccess: (t) => {
          show(run.addTeam.added(t.name));
          onClose();
        },
        onError: (e) => setError(reasonOf(e)),
      },
    );
  };
  return (
    <Sheet visible onClose={onClose} title={run.addTeam.title} testID="add-team-sheet" footer={<Button label={run.addTeam.submit} variant="primary" fullWidth loading={create.isPending} onPress={submit} testID="add-team-submit" />}>
      <Field
        label={run.addTeam.name}
        value={name}
        onChangeText={(v) => {
          setName(v);
          clearError('name');
        }}
        error={errors.name}
        testID="add-team-name"
      />
    </Sheet>
  );
}

function AssignOwnerSheet({ team, onClose, show }: { team: TeamView; onClose: () => void; show: Show }) {
  const [name, setName] = useState('');
  const [digits, setDigits] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors, clearError] = useFormErrors<'name' | 'mobile' | 'email' | 'form'>();
  const assign = useApiMutation('teams', 'assignOwner');
  const submit = () => {
    const mobile = mobileOf(digits);
    const mail = email.trim();
    const next = { name: name.trim() ? undefined : run.addEntry.nameNeeded, mobile: mobile ? undefined : run.addEntry.mobileNeeded, email: !mail || /^[^s@]+@[^s@]+.[^s@]+$/.test(mail) ? undefined : run.assignOwner.emailInvalid };
    setErrors(next);
    if (next.name || next.mobile || next.email || !mobile) return;
    assign.mutate(
      { teamId: team.id, owner: { name: name.trim(), mobile, email: mail || null } },
      {
        onSuccess: (t) => {
          show(run.assignOwner.done(t.owner?.name ?? name.trim(), t.name));
          onClose();
        },
        onError: (e) => setErrors(e.field === 'owner.mobile' ? { mobile: reasonOf(e) } : { form: reasonOf(e) }),
      },
    );
  };
  return (
    <Sheet visible onClose={onClose} title={run.assignOwner.title} testID="assign-owner-sheet" footer={<Button label={run.assignOwner.submit} variant="primary" fullWidth loading={assign.isPending} onPress={submit} testID="assign-owner-submit" />}>
      <Text variant="body" tone="muted" className="mb-3">
        {team.name}
      </Text>
      <View className="gap-3">
        <Field
          label={run.assignOwner.name}
          value={name}
          onChangeText={(v) => {
            setName(v);
            clearError('name', 'form');
          }}
          error={errors.name} autoComplete="name" testID="assign-owner-name" />
        <PhoneInput
          label={run.assignOwner.mobile}
          value={digits}
          onChangeDigits={(v) => {
            setDigits(v);
            clearError('mobile', 'form');
          }}
          error={errors.mobile} testID="assign-owner-mobile" />
        <Field
          label={run.assignOwner.email}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            clearError('email', 'form');
          }}
          hint={run.assignOwner.emailHint}
          error={errors.email}
          inputMode="email"
          keyboardType="email-address"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          testID="assign-owner-email" />
      </View>
      <Text variant="body-sm" tone="muted" className="mt-3">
        {run.assignOwner.hint}
      </Text>
      {team.owner ? (
        <Note tone="warn" className="mt-3">
          {run.assignOwner.replaces(team.owner.name)}
        </Note>
      ) : null}
      {errors.form ? (
        <Text role="alert" variant="label" tone="live" className="mt-3">
          {errors.form}
        </Text>
      ) : null}
    </Sheet>
  );
}

type Member = TeamView['squad'][number];

function SquadRow({ team, member, show, needs }: { team: TeamView; member: Member; show: Show; needs: SquadNeeds }) {
  const update = useApiMutation('teams', 'updateSquadPlayer');
  const remove = useApiMutation('teams', 'removeSquadPlayer');
  const [asking, setAsking] = useState(false);
  return (
    <View testID={`squad-${member.playerId}`} role="listitem" className="border-b border-line-soft py-3">
      <View className="flex-row items-center gap-3">
        <View className="min-w-0 flex-1">
          <Text variant="body-strong" numberOfLines={1}>
            {member.name}
          </Text>
          <Text variant="meta" tone="muted" numeric>
            {[phoneText(member.mobile), run.team.invite[member.inviteStatus], member.isInNextLineup ? run.team.inLineup : null].filter(Boolean).join(', ')}
          </Text>
        </View>
        <Button label={run.team.remove} size="sm" variant="ghost" accessibilityLabel={run.team.removeLabel(member.name)} onPress={() => setAsking(true)} testID={`squad-remove-${member.playerId}`} />
      </View>
      <View className="mt-2 max-w-[320px]">
        <Seg<'mens' | 'womens'>
          testID={`squad-plays-${member.playerId}`}
          accessibilityLabel={`${run.team.playsIn}, ${member.name}`}
          value={member.playsIn}
          onChange={(playsIn) =>
            update.mutate({ teamId: team.id, playerId: member.playerId, playsIn }, { onSuccess: () => show(run.team.updated(member.name)), onError: (e) => show(reasonOf(e), 'live') })
          }
          options={[
            { value: 'mens', label: run.team.mens },
            { value: 'womens', label: run.team.womens },
          ]}
        />
      </View>
      {needs.tiers.length > 0 ? (
        <View className="mt-2 max-w-[480px]">
          <Seg<Tier | 'none'>
            testID={`squad-tier-${member.playerId}`}
            accessibilityLabel={`${leagueUi.tier}, ${member.name}`}
            value={member.tier ?? 'none'}
            onChange={(v) => update.mutate({ teamId: team.id, playerId: member.playerId, tier: v === 'none' ? null : v }, { onSuccess: () => show(run.team.updated(member.name)), onError: (e) => show(reasonOf(e), 'live') })}
            options={tierChoices(needs)}
          />
        </View>
      ) : null}
      {needs.veterans ? (
        <View className="mt-2 w-[200px]">
          <Switch
            label={`${leagueUi.veteran} (${leagueUi.veteranHint(needs.veteranAge)})`}
            value={member.isVeteran ?? false}
            onChange={(isVeteran) => update.mutate({ teamId: team.id, playerId: member.playerId, isVeteran }, { onSuccess: () => show(run.team.updated(member.name)), onError: (e) => show(reasonOf(e), 'live') })}
            testID={`squad-veteran-${member.playerId}`}
          />
        </View>
      ) : null}
      {asking ? (
        <View className="mt-3 gap-2 bg-sunken p-3" role="alert">
          <Text variant="body-sm">{run.team.confirmRemove(member.name)}</Text>
          <View className="flex-row gap-2">
            <Button
              label={run.team.remove}
              size="sm"
              variant="danger"
              loading={remove.isPending}
              testID={`squad-remove-confirm-${member.playerId}`}
              onPress={() =>
                remove.mutate(
                  { teamId: team.id, playerId: member.playerId },
                  {
                    onSuccess: () => show(run.team.removed(member.name)),
                    onError: (e) => {
                      setAsking(false);
                      show(reasonOf(e), 'live');
                    },
                  },
                )
              }
            />
            <Button label={run.print.close} size="sm" variant="outline" onPress={() => setAsking(false)} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Production: the organiser places a player in a squad (an auction's result): name, mobile, plays in, category, veteran. */
function AddPlayer({ team, show, needs }: { team: TeamView; show: Show; needs: SquadNeeds }) {
  const add = useApiMutation('teams', 'addSquadPlayer');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [playsIn, setPlaysIn] = useState<'mens' | 'womens'>('mens');
  const [tier, setTier] = useState<Tier | 'none'>('none');
  const [isVeteran, setVeteran] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const phone = mobileOf(mobile);
    if (name.trim().length < 2 || !phone) return setError(run.team.addNeeds);
    setError(null);
    add.mutate(
      { teamId: team.id, name: name.trim(), mobile: phone, playsIn, photoUrl: null, ...(needs.tiers.length > 0 && tier !== 'none' ? { tier } : {}), ...(needs.veterans ? { isVeteran } : {}) },
      {
        onSuccess: () => {
          show(run.team.added(name.trim()));
          setName('');
          setMobile('');
          setVeteran(false);
        },
        onError: (e) => setError(reasonOf(e)),
      },
    );
  };
  return (
    <View className="mt-4 gap-3 bg-surface p-3" testID="squad-add">
      <Text variant="label-strong">{run.team.addTitle}</Text>
      <View className="gap-3 md:flex-row">
        <View className="md:flex-1">
          <Field label={run.team.addName} value={name} onChangeText={setName} testID="squad-add-name" />
        </View>
        <View className="md:flex-1">
          <PhoneInput label={run.team.addMobile} value={mobile} onChangeDigits={setMobile} testID="squad-add-mobile" />
        </View>
      </View>
      <Seg<'mens' | 'womens'> testID="squad-add-plays" accessibilityLabel={run.team.playsIn} value={playsIn} onChange={setPlaysIn} options={[{ value: 'mens', label: run.team.mens }, { value: 'womens', label: run.team.womens }]} />
      {needs.tiers.length > 0 ? (
        <Seg<Tier | 'none'> testID="squad-add-tier" accessibilityLabel={leagueUi.tier} value={tier} onChange={setTier} options={tierChoices(needs)} />
      ) : null}
      {needs.veterans ? (
        <View className="w-[220px]">
          <Switch label={`${leagueUi.veteran} (${leagueUi.veteranHint(needs.veteranAge)})`} value={isVeteran} onChange={setVeteran} testID="squad-add-veteran" />
        </View>
      ) : null}
      {error ? (
        <Text role="alert" variant="body-sm" tone="live" testID="squad-add-error">
          {error}
        </Text>
      ) : null}
      <View className="flex-row">
        <Button label={run.team.addSubmit} size="sm" variant="primary" loading={add.isPending} disabled={team.squad.length >= team.squadMax} onPress={submit} testID="squad-add-submit" />
      </View>
    </View>
  );
}

function TeamSheet({ team, onClose, onAssign, show, needs }: { team: TeamView; onClose: () => void; onAssign: () => void; show: Show; needs: SquadNeeds }) {
  const [name, setName] = useState(team.name);
  const [errors, setErrors, clearError] = useFormErrors<'name'>();
  const setError = (message?: string) => setErrors(message ? { name: message } : {});
  const rename = useApiMutation('teams', 'update');
  const removeTeam = useApiMutation('teams', 'remove');
  const [removing, setRemoving] = useState(false);
  const drop = () =>
    removeTeam.mutate(
      { teamId: team.id },
      {
        onSuccess: () => {
          show(run.team.teamRemoved(team.name));
          onClose();
        },
        onError: (e) => {
          setRemoving(false);
          show(reasonOf(e), 'live');
        },
      },
    );
  const save = () => {
    if (name.trim().length < 2) return setError(run.addTeam.nameNeeded);
    setError(undefined);
    rename.mutate({ teamId: team.id, name: name.trim() }, { onSuccess: (t) => show(run.team.renamed(t.name)), onError: (e) => setError(reasonOf(e)) });
  };
  return (
    <Sheet visible onClose={onClose} title={team.name} testID="team-sheet">
      <View className="flex-row items-end gap-2">
        <View className="flex-1">
          <Field
            label={run.team.rename}
            value={name}
            onChangeText={(v) => {
              setName(v);
              clearError('name');
            }}
            error={errors.name}
            testID="team-rename"
          />
        </View>
        <Button label={run.team.save} size="md" variant="primary" loading={rename.isPending} onPress={save} testID="team-rename-save" />
      </View>
      <View className="mt-4 flex-row flex-wrap items-center justify-between gap-2 bg-surface p-3">
        <Text variant="body-sm" numeric className="flex-1">
          {team.owner ? run.teams.owner(team.owner.name, phoneText(team.owner.mobile)) : run.teams.noOwner}
        </Text>
        <Button label={run.teams.assign} size="sm" variant="outline" onPress={onAssign} testID="team-sheet-assign" />
      </View>
      <View className="mt-5 flex-row items-baseline justify-between">
        <Text variant="card" heading={3}>
          {run.team.squad}
        </Text>
        <Text variant="label" tone="muted" numeric testID="squad-count">
          {run.teams.squad(team.squad.length)}
        </Text>
      </View>
      <Text variant="meta" tone="muted" className="mb-1">
        {run.team.limits(team.squadMin, team.squadMax)}
      </Text>
      {team.squadIssues && team.squadIssues.length > 0 ? (
        <View className="mb-2 gap-0.5 bg-sunken p-3" testID="squad-issues">
          <Text variant="meta-strong">{leagueUi.squadRules}</Text>
          {team.squadIssues.map((issue) => (
            <Text key={`${issue.code}${issue.tier ?? ''}`} variant="meta" tone="muted" numeric>
              {squadIssueLine(issue, tierNameIn(needs))}
            </Text>
          ))}
        </View>
      ) : null}
      <View role="list">
        {team.squad.map((m) => (
          <SquadRow key={m.playerId} team={team} member={m} show={show} needs={needs} />
        ))}
      </View>
      <AddPlayer team={team} show={show} needs={needs} />
      <View className="mt-6 gap-2 border-t border-line pt-4" testID="team-remove-area">
        {removing ? (
          <>
            <Text variant="body-sm">{run.team.confirmTeamRemove(team.name)}</Text>
            <View className="flex-row flex-wrap gap-2">
              <Button label={run.team.removeTeamConfirm} size="sm" variant="danger" loading={removeTeam.isPending} onPress={drop} testID="team-remove-confirm" />
              <Button label={run.team.keepTeam} size="sm" variant="secondary" onPress={() => setRemoving(false)} testID="team-remove-cancel" />
            </View>
          </>
        ) : (
          <View className="self-start">
            <Button label={run.team.removeTeam} size="sm" variant="outline" accessibilityLabel={run.team.removeLabel(team.name)} onPress={() => setRemoving(true)} testID="team-remove" />
          </View>
        )}
      </View>
    </Sheet>
  );
}

export default function TeamsTab({ tournamentId }: { tournamentId: string }) {
  const t = useTournament(tournamentId);
  const list = useApiInfiniteQuery('teams', 'list', { tournamentId, limit: 100 }, { enabled: t.isSuccess });
  const teams = useAll(list);
  const { notice, show } = useNotice();
  const [sheet, setSheet] = useState<{ kind: 'add' } | { kind: 'assign'; teamId: string } | { kind: 'team'; teamId: string } | null>(null);

  if (t.isPending) return <Loading testID="teams-loading" />;
  if (t.isError) return <Failed error={t.error} onRetry={() => void t.refetch()} />;
  const max = t.data.league?.teamCount ?? 0;
  const teamOf = (id: string) => teams.find((x) => x.id === id);
  const openTeam = sheet && sheet.kind !== 'add' ? teamOf(sheet.teamId) : undefined;
  const full = max > 0 && teams.length >= max;
  const league = t.data.league;
  const needs: SquadNeeds = {
    // The league's categories; a league with tiered matches but no counts uses the letters its matches name.
    tiers: league?.squadRules?.tiers
      ? leagueTiers(league.squadRules)
      : TIER_IDS.filter((id) => league?.tieMatches.some((m) => m.tiers?.includes(id))).map((id) => ({ id, name: id })),
    veterans: (league?.squadRules?.minVeterans ?? 0) > 0 || !!league?.tieMatches.some((m) => m.category === 'veteran'),
    veteranAge: league?.squadRules?.veteranAge ?? null,
  };

  return (
    <View testID="teams-tab">
      <TabHead
        title={run.teams.title}
        count={max > 0 ? run.teams.count(teams.length, max) : undefined}
        testID="teams-count"
        trailing={<Button label={run.teams.add} size="sm" variant="primary" icon="plus" onPress={() => (full ? show(run.teams.full(max), 'live') : setSheet({ kind: 'add' }))} testID="team-add" />}
      />
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <Failed error={list.error} onRetry={() => void list.refetch()} />
      ) : teams.length === 0 ? (
        <Empty testID="teams-empty" icon="users" message={run.teams.empty} actionLabel={run.teams.add} onAction={() => setSheet({ kind: 'add' })} />
      ) : (
        <View role="list" testID="teams-list" className="lg:grid lg:grid-cols-2 lg:gap-x-8">
          {teams.map((team) => (
            <TeamRow key={team.id} team={team} show={show} needs={needs} onOpen={() => setSheet({ kind: 'team', teamId: team.id })} onAssign={() => setSheet({ kind: 'assign', teamId: team.id })} />
          ))}
        </View>
      )}
      {full ? (
        <View className="mt-3 flex-row">
          <Tag label={run.teams.full(max)} tone="line" />
        </View>
      ) : null}
      <Text variant="body-sm" tone="muted" className="mt-4 max-w-[60ch]" testID="teams-note">
        {run.teams.note}
      </Text>
      {sheet?.kind === 'add' ? <AddTeamSheet tournamentId={tournamentId} onClose={() => setSheet(null)} show={show} /> : null}
      {sheet?.kind === 'assign' && openTeam ? <AssignOwnerSheet team={openTeam} onClose={() => setSheet(null)} show={show} /> : null}
      {sheet?.kind === 'team' && openTeam ? <TeamSheet team={openTeam} onClose={() => setSheet(null)} onAssign={() => setSheet({ kind: 'assign', teamId: openTeam.id })} show={show} needs={needs} /> : null}
      {notice}
    </View>
  );
}
