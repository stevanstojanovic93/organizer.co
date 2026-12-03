import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Link, router } from 'expo-router';
import { Check, ChevronDown, Plus, Users } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { detailsSchemaToZod, type Json } from '@organizer/schemas';
import { Button, Card, CardHeader, CardTitle, Input, palette, Text } from '@organizer/ui';
import { CoverPicker } from '@/components/cover-image';
import { occurrenceDates, recurrenceModes, type RecurrenceMode } from '@/lib/activity-recurrence';
import type { CoverInput } from '@/lib/cover-images';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { DateTimeField } from '@/components/date-time-field';
import { DetailsFields, type DetailsValues } from '@/components/details-fields';
import { LoadingScreen } from '@/components/loading-screen';
import { AnchoredMenu } from '@/components/anchored-menu';
import { MemberPicker } from '@/components/member-picker';
import {
  useActivityTypes,
  useCreateActivity,
  useUpdateActivity,
  type ActivityDetail,
  type JoinPolicy,
} from '@/lib/activities';
import { errorMessageKey } from '@/lib/errors';
import { useHasFeature, useMyOrg, useOrgMembers } from '@/lib/org';
import { useOffices } from '@/lib/admin';
import { useTribe, useTribes } from '@/lib/tribes';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';

type LocationKind = 'office' | 'venue' | 'online' | 'tbd';

const defaultSeriesSize = 4;

/**
 * Create or edit an activity. Creating: pick a type, optionally private with invites, or
 * inside a tribe (`tribeId`). Editing (`existing`): type, visibility and tribe stay fixed.
 */
export function ActivityForm({ existing, tribeId, renderLayout }: {
  existing?: ActivityDetail;
  tribeId?: string;
  renderLayout?: (content: ReactNode, action?: ReactNode, feedback?: ReactNode) => ReactNode;
}) {
  const { t } = useTranslation(['activities', 'activityTypes', 'common', 'errors', 'tribes']);
  const { session } = useAuth();
  const { scheme } = useTheme();
  const org = useMyOrg();
  const tribe = useTribe(tribeId);
  const organizationId = existing?.activity.organization_id
    ?? (tribeId ? tribe.data?.tribe.organization_id ?? undefined : org.data?.id);
  const types = useActivityTypes(organizationId, existing?.activity.type_id);
  const members = useOrgMembers(organizationId);
  const customTypes = useHasFeature(organizationId, 'custom_activity_types');
  const create = useCreateActivity();
  const update = useUpdateActivity(existing?.activity.id ?? '');
  const a = existing?.activity;
  const loc = (a?.location ?? { kind: 'tbd' }) as { kind: LocationKind; name?: string };

  const [cover, setCover] = useState<CoverInput>(a?.cover_path ?? null);
  const [recurrence, setRecurrence] = useState<RecurrenceMode>('none');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [typeId, setTypeId] = useState<string | undefined>(a?.type_id);
  const [title, setTitle] = useState(a?.title ?? '');
  const [description, setDescription] = useState(a?.description ?? '');
  const [startsAt, setStartsAt] = useState<Date | null>(a?.starts_at ? new Date(a.starts_at) : null);
  const [startsValid, setStartsValid] = useState(true);
  const [endsAt, setEndsAt] = useState<Date | null>(a?.ends_at ? new Date(a.ends_at) : null);
  const [endsValid, setEndsValid] = useState(true);
  const [locationKind, setLocationKind] = useState<LocationKind>(loc.kind);
  const [locationName, setLocationName] = useState(loc.name ?? '');
  const [min, setMin] = useState(a ? String(a.min_participants) : '');
  const [max, setMax] = useState(a?.max_participants ? String(a.max_participants) : '');
  const [joinPolicy, setJoinPolicy] = useState<JoinPolicy>(a?.join_policy ?? 'open');
  const [waitlist, setWaitlist] = useState(a?.waitlist_enabled ?? true);
  const [isPrivate, setIsPrivate] = useState(false);
  const [notifyOrganization, setNotifyOrganization] = useState(false);
  const [invitees, setInvitees] = useState<string[]>([]);
  const [details, setDetails] = useState<DetailsValues>({
    ...((a?.details ?? {}) as DetailsValues),
    ...((existing?.privateDetails ?? {}) as DetailsValues),
  });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});

  const type = types.data?.find((x) => x.id === typeId);
  const freeform = type?.key === 'freeform' && !type.isCustom;
  const audienceOrg = freeform && !existing && !tribeId && !isPrivate ? organizationId : undefined;
  const offices = useOffices(audienceOrg);
  const teams = useTribes(audienceOrg, true);
  const [target, setTarget] = useState<string>();
  const definition = type?.definition;
  const privateFields = new Set(definition?.uiSchema.fields.filter((f) => f.private).map((f) => f.name));

  if (org.isLoading || tribe.isLoading || types.isLoading) {
    const loading = <LoadingScreen />;
    return renderLayout ? renderLayout(loading) : loading;
  }

  const chooseType = (id: string | undefined) => {
    setTypeId(id);
    setTarget(undefined);
    const selectedType = types.data?.find((item) => item.id === id);
    setDetails(selectedType?.key === 'pikado' && !selectedType.isCustom
      ? { format: 'doubles', gameMode: 'cricket' }
      : {});
    setErrors({});
    const def = selectedType?.definition;
    if (def) {
      setMax(def.defaults.max_participants ? String(def.defaults.max_participants) : '');
    }
  };

  const submit = () => {
    if (!definition || !typeId || !organizationId) return;
    const next: Record<string, string | undefined> = {};
    const required = t('activities:create.required');

    if (title.trim().length < 2) next.title = required;
    if (!startsValid) next.startsAt = t('activities:create.invalidDate');
    if (!endsValid) next.endsAt = t('activities:create.invalidDate');
    if (endsAt && startsAt && endsAt < startsAt) next.endsAt = t('activities:create.endBeforeStart');
    const repeats = !existing && recurrence !== 'none';
    if (repeats) {
      if (!startsAt && startsValid) next.startsAt = t('activities:recurrence.startRequired');
      if (recurrence === 'weekdays' && (!weekdays.length || (startsAt && !weekdays.includes(startsAt.getDay())))) {
        next.weekdays = t('activities:recurrence.invalidWeekdays');
      }
    }
    const minN = min.trim() === '' ? 1 : Number(min);
    const maxN = max.trim() === '' ? null : Number(max);
    if (!Number.isInteger(minN) || minN < 1) next.min = t('errors:invalidDetails');
    if (maxN !== null && (!Number.isInteger(maxN) || maxN < minN)) next.max = t('errors:invalidDetails');
    if (!existing && isPrivate && invitees.length === 0) next.invitees = t('activities:create.mustInvite');

    const publicDetails: Record<string, Json> = {};
    const privateDetails: Record<string, Json> = {};
    for (const [k, v] of Object.entries(details)) {
      if (v === undefined) continue;
      const cleaned = Array.isArray(v) ? v.filter((s) => typeof s === 'string' && s.trim() !== '') : v;
      (privateFields.has(k) ? privateDetails : publicDetails)[k] = cleaned;
    }
    const parsed = detailsSchemaToZod(definition.detailsSchema).safeParse(publicDetails);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? '');
        next[field] = publicDetails[field] === undefined ? required : t('errors:invalidDetails');
      }
    }

    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    const common = {
      title,
      description,
      cover,
      startsAt,
      endsAt,
      location: { kind: locationKind, name: locationName.trim() || undefined },
      minParticipants: minN,
      maxParticipants: maxN,
      waitlistEnabled: waitlist,
      details: publicDetails,
      privateDetails,
    };

    if (existing) {
      const id = existing.activity.id;
      update.mutate(
        { ...common, joinPolicy },
        { onSuccess: () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/(app)/activities/[id]', params: { id } })) },
      );
      return;
    }
    create.mutate(
      {
        ...common,
        organizationId,
        typeId,
        occurrences: startsAt ? occurrenceDates(startsAt, recurrence, defaultSeriesSize, weekdays) : [],
        visibility: tribeId ? 'tribe' : isPrivate ? 'invite' : 'organization',
        joinPolicy: isPrivate && joinPolicy === 'open' ? 'invite' : joinPolicy,
        invitees: isPrivate && !tribeId ? invitees : [],
        notifyOrganization: !isPrivate && !tribeId && notifyOrganization,
        notifyOfficeId: audienceOrg && target?.startsWith('office/') ? target.slice(7) : undefined,
        notifyTeamId: audienceOrg && target?.startsWith('team/') ? target.slice(5) : undefined,
        tribeId: tribeId ?? null,
      },
      { onSuccess: (id) => router.replace({ pathname: '/(app)/activities/[id]', params: { id } }) },
    );
  };

  const fieldError = (key: string) =>
    errors[key] ? (
      <Text role="alert" className="text-sm text-destructive">
        {errors[key]}
      </Text>
    ) : null;

  const mutation = existing ? update : create;

  const feedback = (
    <>
      {mutation.error ? (
        <Text role="alert" className="text-destructive">
          {t(errorMessageKey(mutation.error))}
        </Text>
      ) : null}
      {Object.values(errors).some(Boolean) ? (
        <Text role="alert" className="text-destructive">
          {t('errors:invalidDetails')}
        </Text>
      ) : null}
    </>
  );
  const action = existing ? (
    <Button size="icon" aria-label={t('common:actions.save')} onPress={submit} disabled={!definition} loading={mutation.isPending}>
      {!mutation.isPending ? <Check size={18} color={palette[scheme].primaryForeground} /> : null}
    </Button>
  ) : (
    <Button onPress={submit} disabled={!definition} loading={mutation.isPending}>
      {!mutation.isPending ? <Plus size={18} color={palette[scheme].primaryForeground} /> : null}
      <Text>{t('activities:create.publish')}</Text>
    </Button>
  );

  const content = (
    <>
      {tribeId && tribe.data ? (
        <Text variant="muted" wrapLongWords>
          {t('activities:tribe')}: {tribe.data.tribe.name}
        </Text>
      ) : null}

      {!existing ? (
        <Card className="gap-6">
          <CoverPicker value={cover} onChange={setCover} disabled={mutation.isPending} />
          <CardTitle divided className="text-xl">{t('activities:create.chooseType')}</CardTitle>
          {!definition ? <Text variant="muted">{t('activities:create.chooseTypeHint')}</Text> : null}
          <ChoiceDropdown
            label={t('activities:create.chooseType')}
            options={(types.data ?? []).map((x) => ({ value: x.id, label: x.name ?? t(`activityTypes:${x.key}.name`, { defaultValue: x.key }) }))}
            value={typeId}
            onChange={chooseType}
            required
          />
          {customTypes.data ? (
            <Link href="/(app)/activity-types/propose" asChild>
              <Button variant="ghost" size="sm" className="self-start">
                <Text className="text-muted-foreground">{t('activities:propose.link')}</Text>
              </Button>
            </Link>
          ) : null}
        </Card>
      ) : null}

      {definition ? (
        <>
          <Card className="gap-6">
            <CardTitle divided className="text-xl">{t('activities:create.basics')}</CardTitle>
            {existing ? <CoverPicker value={cover} onChange={setCover} disabled={mutation.isPending} /> : null}
            {type.key === 'freeform' ? <Text variant="muted">{t('activityTypes:freeform.description')}</Text> : null}
            <View className="gap-2">
              <Text variant="label">{t('activities:fields.title')} *</Text>
              <Input value={title} onChangeText={setTitle} invalid={!!errors.title} aria-label={t('activities:fields.title')} maxLength={120} />
              {fieldError('title')}
            </View>
            <View className="gap-2">
              <Text variant="label">{t('activities:fields.description')}</Text>
              <Input
                value={description}
                onChangeText={setDescription}
                multiline
                className="h-24 py-2"
                textAlignVertical="top"
                aria-label={t('activities:fields.description')}
                maxLength={2000}
              />
            </View>
          </Card>

          {definition.uiSchema.fields.length ? (
            <Card className="gap-6">
              <CardTitle divided className="text-xl">{t('activities:create.typeSpecific', { type: type.name ?? t(`activityTypes:${type.key}.name`) })}</CardTitle>
              <DetailsFields
                definition={definition}
                values={details}
                onChange={(name, value) => setDetails((d) => ({ ...d, [name]: value }))}
                errors={errors}
              />
            </Card>
          ) : null}

          <Card className="gap-6">
            <CardTitle divided className="text-xl">{t('activities:create.when')}</CardTitle>
            <View className="gap-2">
              <Text variant="label">{t('activities:fields.startsAt')}</Text>
              <DateTimeField
                label={t('activities:fields.startsAt')}
                value={startsAt}
                invalid={!!errors.startsAt}
                onChange={(d, valid) => {
                  setStartsAt(d);
                  setStartsValid(valid);
                }}
              />
              {!startsAt && recurrence === 'none' ? <Text variant="muted">{t('activities:create.noTime')}</Text> : null}
              {fieldError('startsAt')}
            </View>

            <View className="gap-2">
              <Text variant="label">{t('activities:create.optionalEnd')}</Text>
              <DateTimeField
                label={t('activities:create.optionalEnd')}
                value={endsAt}
                invalid={!!errors.endsAt}
                onChange={(date, valid) => {
                  setEndsAt(date);
                  setEndsValid(valid);
                }}
              />
              {fieldError('endsAt')}
              <Text variant="muted">{t('activities:create.endHint')}</Text>
            </View>

            {!existing ? (
              <View className="gap-6">
                <View className="gap-2">
                  <Text variant="label">{t('activities:recurrence.label')}</Text>
                  <ChoiceDropdown
                    label={t('activities:recurrence.label')}
                    options={recurrenceModes.map((mode) => ({ value: mode, label: t(`activities:recurrence.${mode}`) }))}
                    value={recurrence}
                    onChange={(mode) => setRecurrence(mode ?? 'none')}
                    required
                  />
                </View>
                {recurrence === 'weekdays' ? (
                  <ChoiceDropdown<number>
                    multiple
                    label={t('activities:recurrence.chooseDays')}
                    options={[1, 2, 3, 4, 5, 6, 0].map((day) => ({ value: day, label: t(`activities:recurrence.days.${day}`) }))}
                    value={weekdays}
                    onChange={setWeekdays}
                  />
                ) : null}
                {recurrence === 'weekdays' ? fieldError('weekdays') : null}
              </View>
            ) : null}
          </Card>

          <Card className="gap-6">
            <CardTitle divided className="text-xl">{t('activities:create.where')}</CardTitle>
            <ChoiceDropdown
              label={t('activities:create.where')}
              options={(['office', 'venue', 'online', 'tbd'] as const).map((k) => ({ value: k, label: t(`activities:create.locationKind.${k}`) }))}
              value={locationKind}
              onChange={(v) => setLocationKind(v ?? 'tbd')}
              required
            />
            {locationKind !== 'tbd' ? (
              <Input
                value={locationName}
                onChangeText={setLocationName}
                placeholder={t('activities:create.locationName')}
                aria-label={t('activities:create.locationName')}
                maxLength={120}
              />
            ) : null}
          </Card>

          <Card className="gap-6">
            <CardTitle divided className="text-xl">{t('activities:create.people')}</CardTitle>
            <View className="flex-row gap-6">
              <View className="flex-1 gap-2">
                <Text variant="label">{t('activities:fields.minParticipants')}</Text>
                <Input value={min} onChangeText={setMin} keyboardType="number-pad" placeholder={t('activities:create.optional')} invalid={!!errors.min} aria-label={t('activities:fields.minParticipants')} />
                {fieldError('min')}
              </View>
              <View className="flex-1 gap-2">
                <Text variant="label">{t('activities:fields.maxParticipants')}</Text>
                <Input
                  value={max}
                  onChangeText={setMax}
                  keyboardType="number-pad"
                  placeholder={t('activities:create.unlimited')}
                  invalid={!!errors.max}
                  aria-label={t('activities:fields.maxParticipants')}
                />
                {fieldError('max')}
              </View>
            </View>
          </Card>

          <Card className="gap-6">
            <CardHeader divided className="flex-row items-center gap-3">
              <View accessible={false} className="h-9 w-9 items-center justify-center rounded-lg bg-muted">
                <Users size={19} color={palette[scheme].foreground} />
              </View>
              <Text variant="h3" className="min-w-0 flex-1">{t('activities:fields.joinPolicy')}</Text>
            </CardHeader>
            <ChoiceDropdown
              label={t('activities:fields.joinPolicy')}
              options={(['open', 'approval'] as const).map((k) => ({ value: k, label: t(`activities:joinPolicy.${k}`) }))}
              value={joinPolicy === 'invite' ? 'open' : joinPolicy}
              onChange={(v) => setJoinPolicy(v ?? 'open')}
              required
            />
            {max.trim() !== '' && joinPolicy !== 'approval' ? (
              <View className="gap-2 border-t border-border pt-3">
                <Text variant="label">{t('activities:create.waitlist')}</Text>
                <Text variant="muted">{t('activities:create.waitlistHint')}</Text>
                <ChoiceDropdown
                  label={t('activities:create.waitlist')}
                  options={[
                    { value: true, label: t('common:yes') },
                    { value: false, label: t('common:no') },
                  ]}
                  value={waitlist}
                  onChange={(v) => setWaitlist(v ?? true)}
                  required
                />
              </View>
            ) : null}
          </Card>

          {!existing && !tribeId ? (
            <Card className="gap-6">
              <CardTitle divided className="text-xl">{t('activities:create.privacy')}</CardTitle>
              <ChoiceDropdown
                label={t('activities:create.privacy')}
                options={[
                  { value: false, label: t('activities:create.public') },
                  { value: true, label: t('activities:create.private') },
                ]}
                value={isPrivate}
                onChange={(v) => {
                  setIsPrivate(v ?? false);
                  if (v) { setNotifyOrganization(false); setTarget(undefined); }
                }}
                required
              />
              {isPrivate ? (
                <>
                  <Text variant="muted">{t('activities:create.privateHint')}</Text>
                  <AnchoredMenu renderTrigger={({ open, onPress }) => (
                    <Button variant="outline" aria-expanded={open} onPress={onPress} contentClassName="flex-1 justify-between">
                      <Text>{t('activities:create.inviteTitle')} ({invitees.length})</Text>
                      <ChevronDown size={18} color={palette[scheme].foreground} />
                    </Button>
                  )}>
                    {() => (
                      <MemberPicker members={members.data ?? []} selected={invitees} onChange={setInvitees} exclude={session ? [session.user.id] : []} />
                    )}
                  </AnchoredMenu>
                  {fieldError('invitees')}
                </>
              ) : (
                <View className="gap-2">
                  {freeform ? (
                    <>
                      <Text variant="label">{t('activities:create.notifyAudience')}</Text>
                      <ChoiceDropdown
                        label={t('activities:create.notifyAudience')}
                        value={notifyOrganization ? 'organization' : target ?? 'none'}
                        options={[
                          { value: 'none', label: t('activities:create.notifyNobody') },
                          { value: 'organization', label: t('activities:create.notifyOrganization') },
                          ...(offices.data ?? []).map((office) => ({ value: 'office/' + office.id, label: t('activities:create.notifyOffice', { name: office.name }) })),
                          ...(teams.data ?? []).map((team) => ({ value: 'team/' + team.id, label: t('activities:create.notifyTeam', { name: team.name }) })),
                        ]}
                        onChange={(value) => {
                          setNotifyOrganization(value === 'organization');
                          setTarget(value === 'organization' || value === 'none' ? undefined : value);
                        }}
                        required
                      />
                    </>
                  ) : (
                    <>
                      <Text variant="label">{t('activities:create.notifyOrganization')}</Text>
                      <ChoiceDropdown
                        label={t('activities:create.notifyOrganization')}
                        options={[
                          { value: false, label: t('common:no') },
                          { value: true, label: t('common:yes') },
                        ]}
                        value={notifyOrganization}
                        onChange={(v) => setNotifyOrganization(v ?? false)}
                        required
                      />
                      <Text variant="muted">{t('activities:create.notifyOrganizationHint')}</Text>
                    </>
                  )}
                </View>
              )}
            </Card>
          ) : null}

          {renderLayout ? null : <>{feedback}{action}</>}
        </>
      ) : null}
    </>
  );
  return renderLayout ? renderLayout(content, action, feedback) : content;
}
