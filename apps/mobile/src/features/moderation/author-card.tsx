import type { Contribution } from '@bike-parking/contracts';
import { authorProfileOptions, moderationKeys, userStatusMutationOptions } from '@bike-parking/queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';
import { Avatar } from '../avatar';
import { ListGroup, ListRow } from '../parking/list-group';
import { LoadError } from '../parking/load-error';
import { isActiveAdmin } from './access';

function plural(count: number, one: string, few: string, many: string) {
  const tens = count % 100;
  const ones = count % 10;
  const form = tens > 10 && tens < 20 ? many : ones === 1 ? one : ones > 1 && ones < 5 ? few : many;
  return `${count} ${form}`;
}

function accountAge(createdAt: string) {
  const days = Math.floor((Date.now() - Date.parse(createdAt)) / 86_400_000);
  if (days < 1) return 'Аккаунт создан сегодня';
  if (days < 30) return `Аккаунту ${plural(days, 'день', 'дня', 'дней')}`;
  if (days < 365) return `Аккаунту ${plural(Math.floor(days / 30), 'месяц', 'месяца', 'месяцев')}`;
  return `Аккаунту ${plural(Math.floor(days / 365), 'год', 'года', 'лет')}`;
}

/** Who has sent the parking, how good their submissions are, and the way to block them. */
export function AuthorCard({ id, link = false }: { id: string; link?: boolean }) {
  const { data: session } = authClient.useSession();
  const palette = usePalette();
  const queryClient = useQueryClient();
  const profile = useQuery({
    ...authorProfileOptions(apiUrl, session?.user.id ?? '', id, sessionHeaders),
    enabled: isActiveAdmin(session?.user),
  });
  const status = useMutation({
    ...userStatusMutationOptions(apiUrl, sessionHeaders),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: moderationKeys.all }),
    onError: () => Alert.alert('Не удалось изменить доступ', 'Повторите попытку.'),
  });
  if (!profile.data) {
    return profile.isError
      ? <LoadError message="Не удалось загрузить автора" onRetry={() => void profile.refetch()} />
      : <ActivityIndicator color={palette.secondary} />;
  }
  const author = profile.data;
  const blocked = author.status === 'blocked';

  function confirmBlock() {
    Alert.alert('Заблокировать пользователя?', 'Он не сможет добавлять парковки и фото. Уже отправленные заявки останутся.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Заблокировать', style: 'destructive', onPress: () => status.mutate({ id, status: 'blocked' }) },
    ]);
  }

  return (
    <ListGroup title="Автор">
      <Pressable
        accessibilityRole={link ? 'button' : undefined}
        accessibilityHint={link ? 'Открывает профиль автора' : undefined}
        disabled={!link}
        onPress={() => router.push({ pathname: '/moderation/user/[id]', params: { id } })}
        style={({ pressed }) => [styles.person, pressed && { backgroundColor: palette.border }]}
      >
        <Avatar uri={author.image} name={author.name} />
        <View style={styles.grow}>
          <Text maxFontSizeMultiplier={2} style={[styles.name, { color: palette.text }]}>{author.name}</Text>
          <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{author.nickname}</Text>
          <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{accountAge(author.createdAt)}</Text>
          {blocked && <Text maxFontSizeMultiplier={2} style={[styles.detail, styles.strong, { color: palette.danger }]}>Заблокирован</Text>}
        </View>
        {link && <Image source={require('../../../assets/chevron-right.svg')} tintColor={palette.secondary} style={styles.chevron} />}
      </Pressable>
      <View style={styles.stats}>
        <Stat title="Парковки" value={author.spots} />
        <Stat title="Фото" value={author.photos} />
      </View>
      {/* The server refuses to block administrators, which includes the moderator's own account. */}
      <ListRow
        label={blocked ? 'Разблокировать' : 'Заблокировать'}
        icon={blocked ? require('../../../assets/check.svg') : require('../../../assets/block.svg')}
        danger={!blocked}
        disabled={author.role === 'admin' || status.isPending}
        busy={status.isPending}
        onPress={() => blocked ? status.mutate({ id, status: 'active' }) : confirmBlock()}
      />
    </ListGroup>
  );
}

// The share of accepted submissions among the reviewed ones.
function Stat({ title, value: { total, pending, accepted } }: { title: string; value: Contribution }) {
  const palette = usePalette();
  const reviewed = total - pending;
  const percent = reviewed ? Math.round(accepted / reviewed * 100) : undefined;
  const color = percent === undefined ? palette.secondary : percent >= 80 ? palette.success : percent >= 50 ? palette.warning : palette.danger;
  return (
    <View accessible style={styles.grow}>
      <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{title}</Text>
      <Text maxFontSizeMultiplier={2} style={[styles.percent, { color }]}>{percent === undefined ? 'Нет решений' : `${percent}% одобрено`}</Text>
      <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
        Всего {total}{pending > 0 && ` · на проверке ${pending}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  grow: { flex: 1 },
  name: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
  detail: { fontSize: 14, lineHeight: 19 },
  strong: { fontWeight: '600' },
  stats: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  percent: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  chevron: { width: 16, height: 16 },
});
