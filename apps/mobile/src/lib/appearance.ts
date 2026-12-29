import { useColorScheme } from 'react-native';

export const darkPalette = { background: '#121212', surface: '#252525', text: '#fafafa', textPressed: '#bdbdbd', secondary: '#b7b7b7', accent: '#7ab6ff', border: '#363636', borderPressed: '#505050', success: '#6fd08c', warning: '#f0b75a', danger: '#ff8a80' };

export function usePalette() {
  return useColorScheme() === 'dark'
    ? darkPalette
    : { background: '#ffffff', surface: '#f0f3f6', text: '#14171b', textPressed: '#4a5058', secondary: '#545c65', accent: '#005ed4', border: '#dce0e5', borderPressed: '#c0c6ce', success: '#1d7a3e', warning: '#8a5a00', danger: '#b3262b' };
}
