import { MenuView } from '@expo/ui/community/menu';
import { Image } from 'expo-image';
import { StyleSheet, Text, useColorScheme, View } from 'react-native';
import { usePalette } from '../../lib/appearance';

interface MenuRowProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** A row of a ListGroup that opens a menu with options. */
export function MenuRow<T extends string>({ label, value, options, onChange }: MenuRowProps<T>) {
  const palette = usePalette();
  const colorScheme = useColorScheme() ?? undefined;
  const current = options.find((option) => option.value === value)?.label;
  return (
    <View style={styles.menu}>
      <Text maxFontSizeMultiplier={2} style={[styles.menuLabel, { color: palette.text }]}>{label}</Text>
      <MenuView
        colorScheme={colorScheme}
        actions={options.map((option) => ({ id: option.value, title: option.label, state: option.value === value ? 'on' : 'off' }))}
        onPressAction={({ nativeEvent }) => onChange(nativeEvent.event as T)}
      >
        <View accessible accessibilityRole="button" accessibilityLabel={`${label}: ${current}`} style={styles.menuValue}>
          <Text maxFontSizeMultiplier={2} numberOfLines={1} style={[styles.menuText, { color: palette.secondary }]}>{current}</Text>
          <Image source={require('../../../assets/chevron-right.svg')} tintColor={palette.secondary} style={styles.menuChevron} />
        </View>
      </MenuView>
    </View>
  );
}

const styles = StyleSheet.create({
  menu: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingLeft: 16 },
  menuLabel: { flex: 1, fontSize: 16, lineHeight: 22 },
  menuValue: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16 },
  menuText: { fontSize: 16, lineHeight: 22 },
  menuChevron: { width: 16, height: 16, transform: [{ rotate: '90deg' }] },
});
