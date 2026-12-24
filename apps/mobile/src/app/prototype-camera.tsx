import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, Button, Image, Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function PrototypeCameraScreen() {
  const active = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();
  const [photo, setPhoto] = useState<string>();
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const camera = useRef<CameraView>(null);

  async function capture() {
    setCapturing(true);
    try {
      const image = await camera.current?.takePictureAsync();
      if (image) {
        setReady(false);
        setPhoto(image.uri);
      }
    } catch {
      Alert.alert('Не удалось сделать снимок');
    } finally {
      setCapturing(false);
    }
  }

  if (!permission?.granted) {
    return (
      <SafeAreaView style={styles.actions}>
        <Button title="Разрешить доступ к камере" disabled={!permission} onPress={() => {
          if (permission?.canAskAgain) void requestPermission();
          else void Linking.openSettings();
        }} />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.screen}>
      {photo ? <Image source={{ uri: photo }} style={styles.screen} resizeMode="contain" /> : active && (
        <CameraView ref={camera} style={styles.screen} onCameraReady={() => setReady(true)} />
      )}
      <SafeAreaView edges={['bottom']} style={styles.actions}>
        {photo ? (
          <>
            <Button title="Переснять" onPress={() => setPhoto(undefined)} />
            <Button title="Готово" onPress={() => router.back()} />
          </>
        ) : <Button title="Снять" disabled={!ready || capturing} onPress={() => void capture()} />}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  actions: { padding: 12, gap: 8 },
});
