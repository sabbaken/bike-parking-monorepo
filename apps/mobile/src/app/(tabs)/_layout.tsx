import { useTranslation } from '@bike-parking/i18n';
import { NativeTabs } from 'expo-router/native-tabs';
import { isActiveAdmin } from '../../features/moderation/access';
import { authClient } from '../../lib/auth-client';

export default function TabsLayout() {
  const { t } = useTranslation();
  const { data: session } = authClient.useSession();
  return (
    <NativeTabs>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf="map" md="map" />
        <NativeTabs.Trigger.Label>{t('tabs.map')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="leaderboard">
        <NativeTabs.Trigger.Icon sf="trophy" md="trophy" />
        <NativeTabs.Trigger.Label>{t('tabs.leaderboard')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="moderation" hidden={!isActiveAdmin(session?.user)}>
        <NativeTabs.Trigger.Icon sf="checkmark.shield" md="verified_user" />
        <NativeTabs.Trigger.Label>{t('tabs.moderation')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon sf="gearshape" md="settings" />
        <NativeTabs.Trigger.Label>{t('tabs.settings')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
