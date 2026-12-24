import Constants from 'expo-constants';
import { Platform } from 'react-native';

const metroHost = Constants.expoConfig?.hostUri?.split(':')[0];
const localHost = metroHost ?? (Platform.OS === 'android' ? '10.0.2.2' : 'localhost');
export const apiUrl = process.env.EXPO_PUBLIC_API_URL || `http://${localHost}:3000`;
