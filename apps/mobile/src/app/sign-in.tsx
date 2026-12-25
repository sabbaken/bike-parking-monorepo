import { router, useLocalSearchParams } from 'expo-router';
import { SignInView } from '../features/auth/sign-in-view';

export default function SignInScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  function finish() {
    if (next === 'add-parking') router.replace('/add-parking');
    else close();
  }

  return <SignInView callbackURL="/sign-in" onSuccess={finish} onSkip={close} />;
}
