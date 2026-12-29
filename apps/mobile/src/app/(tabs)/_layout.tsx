import { useTranslation } from '@bike-parking/i18n';
import { moderationSummaryOptions } from '@bike-parking/queries';
import { useQuery } from '@tanstack/react-query';
import { NativeTabs } from 'expo-router/native-tabs';
import { isActiveAdmin } from '../../features/moderation/access';
import { apiUrl } from '../../lib/api-url';
import { authClient, sessionHeaders } from '../../lib/auth-client';

export default function TabsLayout() {
  const { t } = useTranslation();
  const { data: session } = authClient.useSession();
  const admin = isActiveAdmin(session?.user);
  const { data: waiting } = useQuery({
    ...moderationSummaryOptions(apiUrl, session?.user.id ?? '', sessionHeaders),
    enabled: admin,
  });
  const total = waiting ? waiting.spot + waiting.photo + waiting.report : 0;
  return (
    <NativeTabs labelVisibilityMode="labeled">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf="map" md="map" />
        <NativeTabs.Trigger.Label>{t('tabs.map')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="leaderboard">
        <NativeTabs.Trigger.Icon sf="trophy" md="trophy" />
        <NativeTabs.Trigger.Label>{t('tabs.leaderboard')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="moderation" hidden={!admin}>
        <NativeTabs.Trigger.Icon sf="checkmark.shield" md="verified_user" />
        <NativeTabs.Trigger.Label>{t('tabs.moderation')}</NativeTabs.Trigger.Label>
        {/* iOS draws the badge in one size only, so without a number it is a large empty circle. */}
        {total > 0 && <NativeTabs.Trigger.Badge>{total > 99 ? '99+' : String(total)}</NativeTabs.Trigger.Badge>}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon sf="gearshape" md="settings" />
        <NativeTabs.Trigger.Label>{t('tabs.settings')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
