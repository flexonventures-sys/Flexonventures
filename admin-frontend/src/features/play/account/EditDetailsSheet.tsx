/** PLAY-045: the player edits their own name and area (`players.updateMe`); the public profile follows. */
import { useState } from 'react';
import { View } from 'react-native';

import { useApiMutation, type ApiFailure } from '@/api/hooks';
import { meCopy } from '@/copy/play-match';
import { useFormErrors } from '@/features/organiser/errors';
import { Button, Field, Sheet, Text } from '@/ui';

export function EditDetailsSheet({ name, area, onClose }: { name: string; area: string; onClose: () => void }) {
  const update = useApiMutation('players', 'updateMe');
  const [draft, setDraft] = useState({ name, area });
  // Errors clear the moment their field changes, so none stays under a value that was fixed.
  const [errors, setErrors, clearError] = useFormErrors<'name' | 'area' | 'form'>();

  const save = async () => {
    const next = { name: draft.name.trim(), area: draft.area.trim() };
    const found = { ...(next.name ? {} : { name: meCopy.edit.nameMissing }), ...(next.area ? {} : { area: meCopy.edit.areaMissing }) };
    setErrors(found);
    if (found.name || found.area) return;
    try {
      await update.mutateAsync(next);
      onClose();
    } catch (e) {
      setErrors({ form: (e as ApiFailure).code === 'network' ? meCopy.edit.offline : meCopy.edit.failed });
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={meCopy.edit.title}
      testID="edit-details-sheet"
      footer={
        <View className="flex-row flex-wrap gap-2.5">
          <Button label={meCopy.edit.save} variant="primary" loading={update.isPending} onPress={() => void save()} testID="edit-save" />
          <Button label={meCopy.edit.cancel} variant="outline" onPress={onClose} testID="edit-cancel" />
        </View>
      }
    >
      <View className="gap-4">
        <Field label={meCopy.edit.name} value={draft.name} onChangeText={(v) => {
            setDraft((d) => ({ ...d, name: v }));
            clearError('name', 'form');
          }} autoComplete="name" error={errors.name} testID="edit-name" />
        <Field label={meCopy.edit.area} hint={meCopy.edit.areaHint} value={draft.area} onChangeText={(v) => {
            setDraft((d) => ({ ...d, area: v }));
            clearError('area', 'form');
          }} error={errors.area} testID="edit-area" />
        <Text variant="meta" tone="muted">
          {meCopy.edit.mobileNote}
        </Text>
        {errors.form ? (
          <Text role="alert" variant="body-strong" tone="live" testID="edit-failed">
            {errors.form}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}
