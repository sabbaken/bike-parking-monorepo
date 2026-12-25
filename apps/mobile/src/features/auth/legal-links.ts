export const legalLinks = [
  { label: 'Политика приватности', url: process.env.EXPO_PUBLIC_PRIVACY_URL },
  { label: 'Условия использования', url: process.env.EXPO_PUBLIC_TERMS_URL },
].filter((link): link is { label: string; url: string } => !!link.url?.startsWith('https://'));
