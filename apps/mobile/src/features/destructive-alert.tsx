import type { ReactNode } from 'react';
import { Alert } from 'react-native';

export interface DestructiveAlertOptions {
  title: string;
  body: string;
  cancel: string;
  confirm: string;
  onConfirm: () => void;
}

interface DestructiveAlert {
  show: (options: DestructiveAlertOptions) => void;
  // Must be rendered by the screen.
  dialog: ReactNode;
}

function show({ title, body, cancel, confirm, onConfirm }: DestructiveAlertOptions) {
  Alert.alert(title, body, [
    { text: cancel, style: 'cancel' },
    { text: confirm, style: 'destructive', onPress: onConfirm },
  ]);
}

/** An alert with a red confirm button. Android has its own version, because Alert ignores the button style there. */
export function useDestructiveAlert(): DestructiveAlert {
  return { show, dialog: null };
}
