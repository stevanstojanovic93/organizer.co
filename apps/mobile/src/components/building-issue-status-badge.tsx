import { Badge, Text, type BadgeProps } from '@organizer/ui';
import { useTranslation } from 'react-i18next';

import type { BuildingIssueStatus } from '@/lib/building';

const variants = {
  todo: 'outline',
  in_progress: 'default',
  resolved: 'success',
  blocked: 'destructive',
} satisfies Record<BuildingIssueStatus, BadgeProps['variant']>;

export function BuildingIssueStatusBadge({ status }: { status: BuildingIssueStatus }) {
  const { t } = useTranslation('common');
  return (
    <Badge variant={variants[status]}>
      <Text>{t(`building.issueStatuses.${status}`)}</Text>
    </Badge>
  );
}
