import { useState } from 'react';
import { Ellipsis, type LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Button, CardRows, palette, Text } from '@organizer/ui';
import { AnchoredMenu } from '@/components/anchored-menu';
import { ConfirmDialog } from '@/components/confirm-button';
import { useTheme } from '@/providers/theme-provider';

type Action = {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  danger?: boolean;
  rotate?: boolean;
  confirm?: string;
  disabled?: boolean;
};

export function DetailActionMenu({ actions, iconColor }: { actions: (Action | false)[]; iconColor?: string }) {
  const { t } = useTranslation('common');
  const { scheme } = useTheme();
  const [pending, setPending] = useState<Action>();
  const available = actions.filter((action): action is Action => !!action);
  if (!available.length) return null;
  return (
    <>
      <AnchoredMenu fitContent alignEnd renderTrigger={({ open, onPress }) => (
        <Button variant="ghost" size="icon" aria-label={t('moreActions')} aria-expanded={open} onPress={onPress}>
          <Ellipsis size={18} color={iconColor ?? palette[scheme].foreground} />
        </Button>
      )}>
        {(close) => <CardRows className="gap-0">{available.map((action) => (
          <Button key={action.label} variant="ghost" className="h-auto justify-start rounded-none px-4 py-2 web:focus-visible:ring-inset" disabled={action.disabled}
            onPress={() => { close(); if (action.confirm) setPending(action); else action.onPress(); }}>
            <action.icon size={18} color={action.danger ? palette[scheme].destructive : palette[scheme].foreground}
              style={action.rotate ? { transform: [{ rotate: '180deg' }] } : undefined} />
            <Text wrapLongWords className={action.danger ? 'shrink text-destructive' : 'shrink'}>{action.label}</Text>
          </Button>
        ))}</CardRows>}
      </AnchoredMenu>
      {pending && <ConfirmDialog message={pending.confirm} onCancel={() => setPending(undefined)}
        onConfirm={() => { setPending(undefined); pending.onPress(); }} />}
    </>
  );
}
