import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@organizer/ui';

export function AnchoredMenu({ renderTrigger, children, sectionTitle, menuWidth, fitContent, alignEnd = false, maxHeight = 256, renderFooter }: {
  renderTrigger: (triggerProps: { open: boolean; onPress: () => void }) => ReactNode;
  children: (closeMenu: () => void) => ReactNode;
  sectionTitle?: string;
  menuWidth?: number;
  fitContent?: boolean;
  alignEnd?: boolean;
  maxHeight?: number;
  renderFooter?: (closeMenu: () => void) => ReactNode;
}) {
  const [trigger, setTrigger] = useState<ComponentRef<typeof View> | null>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const [overlay, setOverlay] = useState<{ x: number; y: number; width: number; height: number }>();
  const overlayRef = useRef<ComponentRef<typeof View>>(null);
  const closeMenu = () => {
    setAnchor(null);
    setOverlay(undefined);
  };
  const measureOverlay = () => {
    overlayRef.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) setOverlay({ x, y, width, height });
    });
  };
  const insets = useSafeAreaInsets();
  const openMenu = () => {
    trigger?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) setAnchor({ x, y, width, height });
    });
  };

  const menuGap = 6;
  const panelAnchor = anchor && overlay && {
    ...anchor,
    x: anchor.x - overlay.x,
    y: anchor.y - overlay.y,
  };
  const viewportWidth = overlay?.width ?? windowWidth;
  const viewportHeight = overlay?.height ?? windowHeight;
  const anchorBottom = panelAnchor ? panelAnchor.y + panelAnchor.height : 0;
  const spaceAbove = (panelAnchor?.y ?? 0) - insets.top - menuGap;
  const spaceBelow = viewportHeight - anchorBottom - insets.bottom - menuGap;
  const openAbove = spaceBelow < maxHeight && spaceAbove > spaceBelow;

  const panelWidth = menuWidth
    ? Math.min(menuWidth, viewportWidth - insets.left - insets.right - menuGap * 2)
    : panelAnchor?.width;

  const items = anchor ? children(closeMenu) : null;
  const footer = anchor ? renderFooter?.(closeMenu) : null;

  return (
    <>
      <View ref={setTrigger} collapsable={false}>
        {renderTrigger({ open: !!anchor, onPress: openMenu })}
      </View>
      {anchor ? (
        <Modal visible transparent statusBarTranslucent onRequestClose={closeMenu}>
          <View ref={overlayRef} collapsable={false} onLayout={measureOverlay} className="flex-1" accessibilityViewIsModal>
            <Pressable
              accessible={false}
              importantForAccessibility="no"
              tabIndex={-1}
              className="absolute inset-0"
              onPress={closeMenu}
            />
            {panelAnchor ? <View
              className="absolute overflow-hidden rounded-lg border border-foreground/25 bg-card shadow-xl"
              style={{
                ...(fitContent && alignEnd
                  ? {
                      right: Math.max(insets.right + menuGap, viewportWidth - panelAnchor.x - panelAnchor.width),
                      maxWidth: Math.max(0, Math.min(panelAnchor.x + panelAnchor.width, viewportWidth - insets.right - menuGap) - insets.left - menuGap),
                    }
                  : {
                      left: menuWidth
                        ? Math.max(insets.left + menuGap, panelAnchor.x + panelAnchor.width - (panelWidth ?? panelAnchor.width))
                        : panelAnchor.x,
                      width: fitContent ? undefined : panelWidth,
                      maxWidth: fitContent ? viewportWidth - panelAnchor.x - insets.right - menuGap : undefined,
                    }),
                maxHeight: Math.min(maxHeight, Math.max(0, openAbove ? spaceAbove : spaceBelow)),
                ...(openAbove
                  ? { bottom: viewportHeight - panelAnchor.y + menuGap }
                  : { top: anchorBottom + menuGap }),
              }}
            >
              {items != null ? (
                <ScrollView className="min-h-0 shrink" contentContainerClassName="p-1" keyboardShouldPersistTaps="handled">
                  {sectionTitle ? (
                    <Text variant="label" role="heading" className="px-3 pb-1 pt-4 text-muted-foreground">
                      {sectionTitle}
                    </Text>
                  ) : null}
                  {items}
                </ScrollView>
              ) : null}
              {footer != null ? (
                <View className={items != null ? 'gap-3 border-t border-border p-3' : 'gap-3 p-3'}>
                  {footer}
                </View>
              ) : null}
            </View> : null}
          </View>
        </Modal>
      ) : null}
    </>
  );
}
