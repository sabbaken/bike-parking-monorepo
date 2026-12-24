import { useColorScheme } from 'react-native';

export function usePalette() {
  return useColorScheme() === 'dark'
    ? { background: '#121212', surface: '#252525', text: '#fafafa', secondary: '#b7b7b7', accent: '#7ab6ff', border: '#363636' }
    : { background: '#ffffff', surface: '#f0f3f6', text: '#14171b', secondary: '#545c65', accent: '#005ed4', border: '#dce0e5' };
}
