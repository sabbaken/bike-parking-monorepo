import { useTranslation } from '@bike-parking/i18n';
import { Image, type ImageSource } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const welcomeBackground = '#111111';
// Larger sizes break the long Russian words in the middle.
export const maxFontScale = 2;
const signSize = 100;

interface LayoutProps {
  title: string;
  body?: string;
  icon?: ReactNode;
  onSkip?: () => void;
  children: ReactNode;
}

export function WelcomeLayout({ title, body, icon, onSkip, children }: LayoutProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView
        alwaysBounceVertical={false}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingTop: insets.top, paddingBottom: insets.bottom + 28 }]}
      >
        {/* Takes free space until the sign reaches the middle of the screen, and gives it up first when content is tall. */}
        <View style={[styles.top, { maxHeight: (height - signSize) / 2 - insets.top }]}>
          {onSkip && (
            // On a closed iPhone Duo the status bar takes the right side of the screen and its touches.
            <Pressable accessibilityRole="button" hitSlop={8} onPress={onSkip} style={[styles.skip, { marginRight: insets.right }]}>
              <Text maxFontSizeMultiplier={maxFontScale} style={styles.skipLabel}>{t('auth.skip')}</Text>
            </Pressable>
          )}
        </View>
        <View style={styles.sign}>
          {icon ?? <Image source={require('../../../assets/bike-parking-sign.svg')} style={styles.signImage} />}
        </View>
        <View style={styles.bottom}>
          <View style={styles.message}>
            <Text maxFontSizeMultiplier={maxFontScale} accessibilityRole="header" style={styles.title}>{title}</Text>
            {body && <Text maxFontSizeMultiplier={maxFontScale} style={styles.body}>{body}</Text>}
          </View>
          <View style={styles.controls}>{children}</View>
        </View>
      </ScrollView>
    </View>
  );
}

/** The sign of a screen that explains a permission before the system asks for it. */
export function PermissionSign({ icon }: { icon: ImageSource }) {
  return (
    <View style={styles.permissionSign}>
      <Image source={icon} tintColor="#fff" style={styles.permissionIcon} />
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  busy?: boolean;
}

export function WelcomeButton({ label, onPress, icon, disabled = false, busy = false }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { opacity: disabled ? 0.6 : pressed ? 0.8 : 1 }]}
    >
      {icon && <View style={styles.buttonIcon}>{icon}</View>}
      <Text maxFontSizeMultiplier={maxFontScale} style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: welcomeBackground },
  content: { flexGrow: 1, paddingHorizontal: 32 },
  top: { flexGrow: 100, alignItems: 'flex-end' },
  skip: { minHeight: 44, justifyContent: 'center' },
  skipLabel: { color: '#fff', fontSize: 16, fontWeight: '600', letterSpacing: 0.3 },
  sign: { width: signSize, height: signSize, alignSelf: 'center' },
  signImage: { width: signSize, height: signSize },
  permissionSign: { flex: 1, borderRadius: 8, backgroundColor: '#2f5fa5', alignItems: 'center', justifyContent: 'center' },
  permissionIcon: { width: 52, height: 52 },
  bottom: { flexGrow: 1, justifyContent: 'space-between', gap: 32, paddingTop: 32, width: '100%', maxWidth: 420, alignSelf: 'center' },
  message: { gap: 12 },
  title: { color: '#fff', fontSize: 17, fontWeight: '600', letterSpacing: 0.4, textAlign: 'center' },
  body: { color: '#b7b7b7', fontSize: 16, lineHeight: 23, textAlign: 'center' },
  controls: { gap: 12 },
  button: { minHeight: 50, borderRadius: 25, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 52, paddingVertical: 10 },
  buttonIcon: { position: 'absolute', left: 20, top: 0, bottom: 0, justifyContent: 'center' },
  buttonLabel: { color: '#111', fontSize: 16, fontWeight: '600', letterSpacing: 0.3, textAlign: 'center' },
});
