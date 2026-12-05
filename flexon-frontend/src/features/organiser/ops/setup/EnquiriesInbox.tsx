/**
 * Setup, Enquiries (ORG-056): the inbox of Builds, Events and Venues enquiries, with how many are new and
 * "Mark all as read" (the Setup row's badge counts the new ones).
 */
import { View } from 'react-native';

import { useApiMutation, useApiQuery, type ApiFailure } from '@/api/hooks';
import { orgOps } from '@/copy/organiser-ops';
import { EnquiriesScreen } from '@/features/eco/EnquiriesScreen';
import { Button, Text } from '@/ui';

import { useNotice } from '../parts';

export function EnquiriesInbox() {
  const fresh = useApiQuery('enquiries', 'list', { isNew: true, limit: 1 });
  const mark = useApiMutation('enquiries', 'markRead');
  const notice = useNotice();
  const count = fresh.data?.total ?? 0;
  const markAll = async () => {
    try {
      await mark.mutateAsync({ enquiryIds: 'all' });
      notice.show(orgOps.setup.markedRead);
    } catch (e) {
      notice.show((e as ApiFailure).message, 'live');
    }
  };
  return (
    <View className="flex-1">
      {count > 0 ? (
        <View role="status" testID="enquiries-new" className="flex-row flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-2.5 md:px-8">
          <Text variant="body-strong" className="min-w-0 flex-1">
            {orgOps.setup.enquiriesUnread(count)}
          </Text>
          <Button label={orgOps.setup.markRead} size="sm" variant="outline" loading={mark.isPending} onPress={() => void markAll()} testID="enquiries-mark-read" />
        </View>
      ) : null}
      <EnquiriesScreen />
      {notice.view}
    </View>
  );
}
