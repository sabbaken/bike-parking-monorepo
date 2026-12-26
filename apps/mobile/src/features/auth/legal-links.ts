export const legalLinks = [
  { id: 'privacy' as const, url: process.env.EXPO_PUBLIC_PRIVACY_URL },
  { id: 'terms' as const, url: process.env.EXPO_PUBLIC_TERMS_URL },
].filter((link): link is typeof link & { url: string } => !!link.url?.startsWith('https://'));
