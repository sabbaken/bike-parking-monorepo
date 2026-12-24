import { distanceMeters, submissionLimits } from '@bike-parking/contracts';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { ParkingPinMap } from '../features/submissions/parking-pin-map';
import { usePalette } from '../lib/appearance';
import { choosePoint } from '../state/parking-draft';
import type { RootState } from '../state/store';

export default function SelectPositionScreen() {
  const draft = useSelector((state: RootState) => state.parkingDraft);
  const [point, setPoint] = useState(draft?.coordinates);
  const dispatch = useDispatch();
  const palette = usePalette();
  const tooFar = !!point && !!draft?.position && distanceMeters(point, draft.position) > submissionLimits.offsetMeters;

  return (
    <View style={styles.map}>
      <Stack.Screen options={{
        headerLeft: () => <Button title="Отмена" onPress={() => router.back()} />,
        headerRight: () => <Button title="Готово" disabled={!point || tooFar} onPress={() => {
          if (!point) return;
          dispatch(choosePoint({ coordinates: point, recenter: true }));
          router.back();
        }} />,
      }} />
      {draft?.coordinates && <ParkingPinMap initialPoint={draft.coordinates} onPointChange={setPoint} />}
      <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.hint, { backgroundColor: palette.background }]}>
        <Text style={{ color: palette.text }}>
          {tooFar ? 'Переместите маркер в пределах 75 м от измеренной позиции.' : 'Перемещайте карту, пока маркер не окажется на парковке.'}
        </Text>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  hint: { padding: 18 },
});
