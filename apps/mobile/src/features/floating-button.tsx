import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

const glass = isLiquidGlassAvailable();

interface FloatingButtonProps extends Pick<PressableProps, 'accessibilityLabel' | 'accessibilityState' | 'disabled' | 'hitSlop' | 'onLayout'> {
  color: string;
  onPress: () => void;
  // Where the button stands.
  placement?: StyleProp<ViewStyle>;
  // Its size, shape and the layout of the content.
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}

// A button above the map. Liquid Glass itself grows, stretches after the finger and lights up while it is held.
// Buttons inside the content only change their color, see PillButton.
export function FloatingButton({ color, placement, style, children, ...props }: FloatingButtonProps) {
  return (
    <Pressable accessibilityRole="button" {...props} style={placement}>
      {({ pressed }) => (
        <GlassView isInteractive tintColor={color} style={[style, !glass && { backgroundColor: color, opacity: pressed ? 0.8 : 1 }]}>
          {children}
        </GlassView>
      )}
    </Pressable>
  );
}
