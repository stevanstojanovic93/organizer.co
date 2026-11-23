import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, Card, Text } from '@organizer/ui';
import { DateTimeField } from '@/components/date-time-field';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { type ActivityDetail, type NewActivity, useActivity, useCreateActivity } from '@/lib/activities';
import { errorMessageKey } from '@/lib/errors';

export default function CopyActivity() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('activities');
  const activity = useActivity(id);

  if (activity.isLoading) return <LoadingScreen />;
  return (
    <Screen header={<SubHeader title={t('copy.title')} />}>
      {activity.data?.me.isHost ? <CopyForm key={id} source={activity.data} /> : <Text>{t('detail.notFound')}</Text>}
    </Screen>
  );
}

function CopyForm({ source }: { source: ActivityDetail }) {
  const { t } = useTranslation(['activities', 'errors']);
  const create = useCreateActivity();
  const [startsAt, setStartsAt] = useState<Date | null>(null);
  const [valid, setValid] = useState(true);
  const activity = source.activity;
  const sameTime = startsAt?.getTime() === Date.parse(activity.starts_at ?? '');
  const duration = activity.starts_at && activity.ends_at
    ? Date.parse(activity.ends_at) - Date.parse(activity.starts_at)
    : null;

  const copy = () => {
    if (!startsAt || !valid || sameTime || create.isPending) return;
    create.mutate({
      organizationId: activity.organization_id,
      typeId: activity.type_id,
      tribeId: activity.tribe_id,
      title: activity.title,
      description: activity.description ?? undefined,
      visibility: activity.visibility,
      startsAt,
      endsAt: duration === null ? null : new Date(startsAt.getTime() + duration),
      occurrences: [startsAt],
      location: activity.location as NewActivity['location'],
      minParticipants: activity.min_participants,
      maxParticipants: activity.max_participants,
      joinPolicy: activity.join_policy,
      waitlistEnabled: activity.waitlist_enabled,
      details: activity.details as NewActivity['details'],
      privateDetails: source.privateDetails ?? {},
      invitees: [],
      cover: activity.cover_path,
      copyFields: {
        office_id: activity.office_id,
        tags: activity.tags,
        join_deadline: activity.starts_at && activity.join_deadline
          ? new Date(startsAt.getTime() + Date.parse(activity.join_deadline) - Date.parse(activity.starts_at)).toISOString()
          : null,
        schema_version: activity.schema_version,
      },
    }, {
      onSuccess: (id) => router.replace({ pathname: '/(app)/activities/[id]', params: { id } }),
    });
  };

  return (
    <Card>
      <Text variant="h2">{activity.title}</Text>
      <Text variant="label">{t('activities:fields.startsAt')}</Text>
      <DateTimeField
        label={t('activities:fields.startsAt')}
        value={startsAt}
        invalid={!valid || sameTime}
        onChange={(date, isValid) => { setStartsAt(date); setValid(isValid); }}
      />
      {!valid || sameTime ? (
        <Text role="alert" className="text-destructive">
          {t(sameTime ? 'activities:copy.differentTime' : 'activities:create.invalidDate')}
        </Text>
      ) : null}
      {activity.visibility === 'invite' ? <Text variant="muted">{t('activities:copy.privateHint')}</Text> : null}
      {create.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(create.error))}</Text> : null}
      <Button onPress={copy} disabled={!startsAt || !valid || sameTime} loading={create.isPending}>
        <Text>{t('activities:copy.title')}</Text>
      </Button>
    </Card>
  );
}
