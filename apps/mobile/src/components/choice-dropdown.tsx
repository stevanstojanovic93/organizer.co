import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown } from 'lucide-react-native';

import { Button, palette, Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

type ChoiceValue = string | number | boolean;

type Selection<T> =
  | { multiple?: false; value: T | null | undefined; onChange: (value: T | undefined) => void; required?: boolean }
  | { multiple: true; value: T[]; onChange: (value: T[]) => void };

export function ChoiceDropdown<T extends ChoiceValue>(props: Selection<T> & {
  label: string;
  options: { value: T; label: string }[];
  emptyLabel?: string;
  placeholder?: string;
  loading?: boolean;
  errorMessage?: string;
}) {
  const { label, options, emptyLabel, placeholder, loading, errorMessage } = props;
  const { t } = useTranslation('common');
  const isSelected = (value: T) => props.multiple ? props.value.includes(value) : props.value === value;
  const summary = options.filter(({ value }) => isSelected(value)).map((option) => option.label).join(', ') || placeholder || label;
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { scheme } = useTheme();
  const closeMenu = () => setAnchor(null);
  const openMenu = () => {
    trigger.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) setAnchor({ x, y, width, height });
    });
  };

  const menuGap = 6;
  const menuMaxHeight = 256;
  const anchorBottom = anchor ? anchor.y + anchor.height : 0;
  const spaceAbove = (anchor?.y ?? 0) - insets.top - menuGap;
  const spaceBelow = windowHeight - anchorBottom - insets.bottom - menuGap;
  const openAbove = spaceBelow < menuMaxHeight && spaceAbove > spaceBelow;

  return (
    <>
      <View ref={trigger} collapsable={false}>
        <Button
          variant="outline"
          className="h-auto min-h-11 justify-between py-2"
          aria-label={summary === label ? label : `${label}: ${summary}`}
          aria-expanded={!!anchor}
          onPress={openMenu}
        >
          <Text wrapLongWords className="flex-1">{summary}</Text>
          <ChevronDown size={18} color={palette[scheme].foreground} />
        </Button>
      </View>
      {anchor ? (
        <Modal visible transparent statusBarTranslucent onRequestClose={closeMenu}>
          <View className="flex-1" accessibilityViewIsModal>
            <Pressable
              accessible={false}
              importantForAccessibility="no"
              tabIndex={-1}
              className="absolute inset-0"
              onPress={closeMenu}
            />
            <ScrollView
              className="absolute rounded-lg border border-border bg-card shadow-lg"
              contentContainerClassName="p-1"
              style={{
                left: anchor.x,
                width: anchor.width,
                maxHeight: Math.min(menuMaxHeight, Math.max(0, openAbove ? spaceAbove : spaceBelow)),
                ...(openAbove
                  ? { bottom: windowHeight - anchor.y + menuGap }
                  : { top: anchorBottom + menuGap }),
              }}
            >
              {loading ? (
                <Text variant="muted" className="px-3 py-2">{t('states.loading')}</Text>
              ) : errorMessage ? (
                <Text role="alert" className="px-3 py-2 text-destructive">{errorMessage}</Text>
              ) : options.length ? (
                <View role={props.multiple ? 'group' : 'radiogroup'} aria-label={label}>
                  {options.map((option) => {
                    const selected = isSelected(option.value);
                    return (
                      <Pressable
                        key={String(option.value)}
                        role={props.multiple ? 'checkbox' : 'radio'}
                        aria-checked={selected}
                        className="min-h-11 flex-row items-center gap-2 rounded-md px-3 py-2 active:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-ring"
                        onPress={() => {
                          if (props.multiple) {
                            props.onChange(selected
                              ? props.value.filter((value) => value !== option.value)
                              : [...props.value, option.value]);
                          } else {
                            props.onChange(selected && !props.required ? undefined : option.value);
                            closeMenu();
                          }
                        }}
                      >
                        <Text wrapLongWords className="flex-1">{option.label}</Text>
                        {selected ? <Check size={18} color={palette[scheme].foreground} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <Text variant="muted" className="px-3 py-2">{emptyLabel ?? t('noOptions')}</Text>
              )}
            </ScrollView>
          </View>
        </Modal>
      ) : null}
    </>
  );
}
