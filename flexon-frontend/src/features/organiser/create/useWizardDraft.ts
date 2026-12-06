/**
 * The wizard's draft on this device (ORG-012 step 5): read once after the first render, written on every change,
 * removed after Publish or "Start again". `?from=<id>` starts a copy of that tournament (ORG-072); `?edit=<id>`
 * opens that published tournament for editing, kept apart from the new tournament's draft.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useApiQuery } from '@/api/hooks';
import { storage } from '@/storage';
import { useHydrated } from '@/ui';

import {
  createDraft,
  draftForEdit,
  draftFromTournament,
  venueDate,
  WizardDraftSchema,
  type WizardDraft,
} from './draft';

const KEY = 'organiser/wizard-draft';
const EDIT_KEY = 'organiser/wizard-edit';
const keyOf = (draft: WizardDraft) => (draft.editing ? EDIT_KEY : KEY);

const newClientId = () =>
  `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
/** The venue's date today: the default day entries open. */
const today = () => venueDate(new Date().toISOString());

export type DraftState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; draft: WizardDraft; resumed: boolean };

export function useWizardDraft() {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useLocalSearchParams<{ from?: string; edit?: string }>();
  const edit = hydrated && typeof params.edit === 'string' && params.edit ? params.edit : null;
  const from = edit ?? (hydrated && typeof params.from === 'string' && params.from ? params.from : null);
  const [state, setState] = useState<DraftState>({ status: 'loading' });
  const started = useRef(false);

  const source = useApiQuery(
    'tournaments',
    'get',
    { tournamentId: from ?? '' },
    { enabled: from !== null, live: false },
  );
  const sourceForm = useApiQuery(
    'tournaments',
    'getForm',
    { tournamentId: from ?? '' },
    { enabled: from !== null, live: false },
  );

  useEffect(() => {
    if (!hydrated || started.current) return;
    if (from) {
      if (!source.data || !sourceForm.data) return;
      started.current = true;
      const draft = edit ? draftForEdit(source.data, sourceForm.data) : draftFromTournament(source.data, sourceForm.data, newClientId());
      void storage.set(keyOf(draft), draft).then(() => {
        setState({ status: 'ready', draft, resumed: false });
        if (!edit) router.setParams({ from: undefined });
      });
      return;
    }
    started.current = true;
    void storage.get(KEY, WizardDraftSchema).then((saved) => {
      if (saved) setState({ status: 'ready', draft: saved, resumed: saved.step > 0 });
      else {
        const draft = createDraft('doubles', newClientId(), today());
        void storage.set(KEY, draft);
        setState({ status: 'ready', draft, resumed: false });
      }
    });
  }, [hydrated, from, edit, source.data, sourceForm.data, router]);

  const update = useCallback((change: (draft: WizardDraft) => WizardDraft) => {
    setState((current) => {
      if (current.status !== 'ready') return current;
      const draft = change(current.draft);
      if (draft === current.draft) return current;
      void storage.set(keyOf(draft), draft);
      return { ...current, draft };
    });
  }, []);

  /** A fresh draft (Start again); the old one's photos stay unused on the server. */
  const restart = useCallback(() => {
    const draft = createDraft('doubles', newClientId(), today());
    void storage.set(KEY, draft);
    setState({ status: 'ready', draft, resumed: false });
  }, []);

  /** After Publish, or after saving (or discarding) an edit. */
  const clear = useCallback(() => (state.status === 'ready' && state.draft.editing ? storage.remove(EDIT_KEY) : storage.remove(KEY)), [state]);

  const failed =
    state.status === 'loading' && from !== null && (source.isError || sourceForm.isError);
  return { state: failed ? ({ status: 'failed' } as const) : state, update, restart, clear };
}
