import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { useDispatch } from 'react-redux';
import { usePalette } from '../lib/appearance';
import { hideToast } from '../state/toast';

const glass = isLiquidGlassAvailable();
const visibleMs = 4_000;

export function Toast({ message, top }: { message: string; top: number }) {
  const palette = usePalette();
  const dispatch = useDispatch();

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(() => dispatch(hideToast()), visibleMs);
    return () => clearTimeout(timer);
  }, [dispatch, message]);

  return (
    <View pointerEvents="none" style={[styles.place, { top }]}>
      <GlassView style={[styles.toast, !glass && { backgroundColor: palette.background }]}>
        <Image source={require('../../assets/check.svg')} tintColor={palette.success} style={styles.icon} />
        <Text maxFontSizeMultiplier={2} style={[styles.text, { color: palette.text }]}>{message}</Text>
      </GlassView>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderRadius: 24, paddingHorizontal: 20, paddingVertical: 12 },
  icon: { width: 18, height: 18 },
  text: { flexShrink: 1, fontSize: 16, fontWeight: '600' },
});
