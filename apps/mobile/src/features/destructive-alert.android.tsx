import { AlertDialog, Host, Text, TextButton } from '@expo/ui/jetpack-compose';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { usePalette } from '../lib/appearance';
import type { DestructiveAlertOptions } from './destructive-alert';

export function useDestructiveAlert() {
  const palette = usePalette();
  const [options, setOptions] = useState<DestructiveAlertOptions>();
  const close = () => setOptions(undefined);

  const dialog = options && (
    <Host matchContents style={styles.host}>
      <AlertDialog
        colors={{ containerColor: palette.surface, titleContentColor: palette.text, textContentColor: palette.secondary }}
        onDismissRequest={close}
      >
        <AlertDialog.Title><Text>{options.title}</Text></AlertDialog.Title>
        <AlertDialog.Text><Text>{options.body}</Text></AlertDialog.Text>
        <AlertDialog.DismissButton>
          <TextButton colors={{ contentColor: palette.accent }} onClick={close}><Text>{options.cancel}</Text></TextButton>
        </AlertDialog.DismissButton>
        <AlertDialog.ConfirmButton>
          <TextButton
            colors={{ contentColor: palette.danger }}
            onClick={() => {
              close();
              options.onConfirm();
            }}
          >
            <Text>{options.confirm}</Text>
          </TextButton>
        </AlertDialog.ConfirmButton>
      </AlertDialog>
    </Host>
  );

  return { show: setOptions, dialog };
}

const styles = StyleSheet.create({
  // The dialog has its own window, the host must not take space on the screen.
  host: { position: 'absolute' },
});
