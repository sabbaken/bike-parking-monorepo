import { NativeTabs } from 'expo-router/native-tabs';
import { isActiveAdmin } from '../../features/moderation/access';
import { authClient } from '../../lib/auth-client';

export default function TabsLayout() {
  const { data: session } = authClient.useSession();
  return (
    <NativeTabs>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf="map" md="map" />
        <NativeTabs.Trigger.Label>Карта</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="my-spots">
        <NativeTabs.Trigger.Icon sf="mappin.circle" md="place" />
        <NativeTabs.Trigger.Label>Мои места</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="moderation" hidden={!isActiveAdmin(session?.user)}>
        <NativeTabs.Trigger.Icon sf="checkmark.shield" md="verified_user" />
        <NativeTabs.Trigger.Label>Модерация</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon sf="gearshape" md="settings" />
        <NativeTabs.Trigger.Label>Настройки</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
