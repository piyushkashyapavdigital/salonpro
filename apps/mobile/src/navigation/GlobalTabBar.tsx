import React, { createContext, useContext, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, font, radius, shadow, space } from '../shared/theme';
import { GuideTour } from '../guide/GuideMode';

export type GlobalTabItem = {
  name: string;
  label: string;
  icon: string;
};

export type WorkspaceName = 'platform' | 'vendor' | 'client';

/**
 * The active tab inside the nested tab navigator.
 *
 * The stack cannot see a child's tab state reliably, so the tab navigator
 * reports itself here and the bar renders that value.
 */
type WorkspaceTabValue = {
  active: string;
  setActive: (name: string) => void;
};

const WorkspaceTabContext = createContext<WorkspaceTabValue>({
  active: '',
  setActive: () => {},
});

export function useWorkspaceTab(): WorkspaceTabValue {
  return useContext(WorkspaceTabContext);
}

function TabButton({
  item,
  active,
  onPress,
}: {
  item: GlobalTabItem;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={item.label}
      style={styles.item}
    >
      <View style={[styles.iconWrap, active && styles.iconWrapActive]}>
        <MaterialIcons name={item.icon} size={22} color={active ? colors.brand500 : colors.ink400} />
      </View>
      <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
        {item.label}
      </Text>
    </Pressable>
  );
}

/**
 * The bottom bar for every workspace screen: a clean white iOS-style bar with a
 * hairline top border and blue active tab. It lives in the stack's `layout` so
 * it survives pushed detail screens.
 */
export function GlobalTabBar({
  items,
  active,
  onSelect,
}: {
  items: readonly GlobalTabItem[];
  active: string;
  onSelect: (name: string) => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space(2)) }]}>
      {items.map((item) => (
        <TabButton
          key={item.name}
          item={item}
          active={item.name === active}
          onPress={() => onSelect(item.name)}
        />
      ))}
    </View>
  );
}

/**
 * Wraps a native stack with the persistent tab bar. The navigator passes its
 * own state and navigation helpers, so the bar can identify the current screen
 * and switch tabs without a second navigation container. Guide mode draws its
 * tour card for the current screen just above the bar.
 */
export function WorkspaceShell({
  children,
  state,
  navigation,
  items,
  detailTabs,
  initialTab,
  workspace,
}: {
  children: React.ReactNode;
  state: any;
  navigation: any;
  items: readonly GlobalTabItem[];
  detailTabs: Record<string, string>;
  initialTab: string;
  workspace: WorkspaceName;
}) {
  const [tabActive, setTabActive] = useState(initialTab);

  const route = state.routes[state.index ?? 0];
  const active = route?.name === 'Main' ? tabActive : detailTabs[route?.name] ?? tabActive;
  const resolved = items.some((item) => item.name === active) ? active : items[0]?.name ?? '';
  const screenName = route?.name === 'Main' ? resolved : route?.name ?? '';
  const guideKey = `${workspace}:${screenName}`;

  return (
    <WorkspaceTabContext.Provider value={{ active: tabActive, setActive: setTabActive }}>
      <View style={styles.shell}>
        <View style={styles.content}>{children}</View>
        <GlobalTabBar
          items={items}
          active={resolved}
          onSelect={(name) => {
            setTabActive(name);
            navigation.navigate('Main', { screen: name });
          }}
        />
        <GuideTour guideKey={guideKey} />
      </View>
    </WorkspaceTabContext.Provider>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.canvas },
  content: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.98)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: space(1.5),
    paddingHorizontal: space(1),
    ...shadow.card,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 2,
    minHeight: 50,
  },
  iconWrap: {
    width: 44,
    height: 28,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: { backgroundColor: colors.brand100 },
  label: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: font.weight.medium,
    color: colors.ink400,
  },
  labelActive: { color: colors.brand500, fontWeight: font.weight.semibold },
});
