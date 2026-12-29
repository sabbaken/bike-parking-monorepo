import { Stack } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import { ActivityIndicator, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePalette } from '../../lib/appearance';
import { FormHeader, type HeaderAction } from './form-header';

interface ScreenHeaderProps {
  title: string;
  cancel?: HeaderAction;
  // A plain button opens something else instead of confirming.
  confirm?: HeaderAction & { icon: SFSymbol; plain?: boolean };
}

/** The system header with its round buttons on iOS, which needs `headerShown` in the layout. Android draws its own. */
export function ScreenHeader({ title, cancel, confirm }: ScreenHeaderProps) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  if (Platform.OS !== 'ios') return <FormHeader title={title} paddingTop={insets.top} left={cancel} right={confirm} />;

  return (
    <Stack.Screen options={{
      title,
      unstable_headerLeftItems: () => cancel ? [{
        type: 'button',
        label: cancel.label,
        accessibilityLabel: cancel.label,
        icon: { type: 'sfSymbol', name: 'xmark' },
        tintColor: palette.text,
        disabled: cancel.disabled,
        onPress: cancel.onPress,
      }] : [],
      unstable_headerRightItems: () => !confirm ? [] : confirm.busy ? [{
        type: 'custom',
        element: <ActivityIndicator accessibilityLabel={confirm.label} color={palette.secondary} style={{ width: 36, height: 36 }} />,
      }] : [{
        type: 'button',
        label: confirm.label,
        accessibilityLabel: confirm.label,
        icon: { type: 'sfSymbol', name: confirm.icon },
        variant: confirm.plain ? 'plain' : 'prominent',
        tintColor: confirm.plain ? palette.text : palette.accent,
        disabled: confirm.disabled,
        onPress: confirm.onPress,
      }],
    }} />
  );
}
