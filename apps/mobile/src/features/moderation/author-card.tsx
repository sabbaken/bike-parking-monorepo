import type { Contribution } from '@bike-parking/contracts';
import { i18n, useTranslation } from '@bike-parking/i18n';
import { authorProfileOptions, moderationKeys, userStatusMutationOptions } from '@bike-parking/queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { apiUrl } from '../../lib/api-url';
import { usePalette } from '../../lib/appearance';
import { authClient, sessionHeaders } from '../../lib/auth-client';
import { Avatar } from '../avatar';
import { useDestructiveAlert } from '../destructive-alert';
import { ListGroup, ListRow } from '../parking/list-group';
import { LoadError } from '../parking/load-error';
import { isActiveAdmin } from './access';

function accountAge(createdAt: string) {
  const days = Math.floor((Date.now() - Date.parse(createdAt)) / 86_400_000);
  if (days < 1) return i18n.t('author.createdToday');
  if (days < 30) return i18n.t('author.ageDays', { count: days });
  if (days < 365) return i18n.t('author.ageMonths', { count: Math.floor(days / 30) });
  return i18n.t('author.ageYears', { count: Math.floor(days / 365) });
}

function useProfile(id: string | null) {
  const { data: session } = authClient.useSession();
  return useQuery({
    ...authorProfileOptions(apiUrl, session?.user.id ?? '', id ?? '', sessionHeaders),
    enabled: isActiveAdmin(session?.user) && !!id,
  });
}

/** An author or a moderator in one line that opens their profile. A deleted account has no id. */
export function PersonRow({ id, nickname, role, children }: { id: string | null; nickname: string; role: string; children?: ReactNode }) {
  const { t } = useTranslation();
  const palette = usePalette();
  const { data: person } = useProfile(id);
  return (
    <Pressable
      accessibilityRole={id ? 'button' : undefined}
      accessibilityHint={id ? t('author.openProfile') : undefined}
      disabled={!id}
      onPress={() => id && router.push({ pathname: '/moderation/user/[id]', params: { id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Avatar uri={person?.image} name={nickname} size={40} />
      <View style={styles.grow}>
        <Text maxFontSizeMultiplier={2} style={[styles.name, { color: palette.text }]}>{nickname}</Text>
        <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{role}</Text>
        {person?.status === 'blocked' && <Text maxFontSizeMultiplier={2} style={[styles.detail, styles.strong, { color: palette.danger }]}>{t('author.blocked')}</Text>}
      </View>
      {children}
      {id && <Image source={require('../../../assets/chevron-right.svg')} tintColor={palette.secondary} style={styles.chevron} />}
    </Pressable>
  );
}

/** Who the user is, how good their submissions are, and the way to block them. */
export function AuthorCard({ id }: { id: string }) {
  const { t } = useTranslation();
  const palette = usePalette();
  const queryClient = useQueryClient();
  const profile = useProfile(id);
  const blockAlert = useDestructiveAlert();
  const status = useMutation({
    ...userStatusMutationOptions(apiUrl, sessionHeaders),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: moderationKeys.all }),
    onError: () => Alert.alert(t('author.accessFailed'), t('common.tryAgain')),
  });
  if (!profile.data) {
    return profile.isError
      ? <LoadError message={t('author.loadFailed')} onRetry={() => void profile.refetch()} />
      : <ActivityIndicator color={palette.secondary} />;
  }
  const author = profile.data;
  const blocked = author.status === 'blocked';

  function confirmBlock() {
    blockAlert.show({
      title: t('author.blockTitle'),
      body: t('author.blockBody'),
      cancel: t('common.cancel'),
      confirm: t('author.block'),
      onConfirm: () => status.mutate({ id, status: 'blocked' }),
    });
  }

  return (
    <>
      <ListGroup>
        <View style={styles.person}>
          <Avatar uri={author.image} name={author.name} />
          <View style={styles.grow}>
            <Text maxFontSizeMultiplier={2} style={[styles.name, { color: palette.text }]}>{author.name}</Text>
            <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{author.nickname}</Text>
            <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{accountAge(author.createdAt)}</Text>
            {blocked && <Text maxFontSizeMultiplier={2} style={[styles.detail, styles.strong, { color: palette.danger }]}>{t('author.blocked')}</Text>}
          </View>
        </View>
        <View style={styles.stats}>
          <Stat title={t('moderation.spots')} value={author.spots} />
          <Stat title={t('photos.title')} value={author.photos} />
        </View>
        {/* The server refuses to block administrators, which includes the moderator's own account. */}
        <ListRow
          label={blocked ? t('author.unblock') : t('author.block')}
          icon={blocked ? require('../../../assets/check.svg') : require('../../../assets/block.svg')}
          danger={!blocked}
          disabled={author.role === 'admin' || status.isPending}
          busy={status.isPending}
          onPress={() => blocked ? status.mutate({ id, status: 'active' }) : confirmBlock()}
        />
      </ListGroup>
      {blockAlert.dialog}
    </>
  );
}

// The share of accepted submissions among the reviewed ones.
function Stat({ title, value: { total, pending, accepted } }: { title: string; value: Contribution }) {
  const { t } = useTranslation();
  const palette = usePalette();
  const reviewed = total - pending;
  const percent = reviewed ? Math.round(accepted / reviewed * 100) : undefined;
  const color = percent === undefined ? palette.secondary : percent >= 80 ? palette.success : percent >= 50 ? palette.warning : palette.danger;
  return (
    <View accessible style={styles.grow}>
      <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>{title}</Text>
      <Text maxFontSizeMultiplier={2} style={[styles.percent, { color }]}>{percent === undefined ? t('author.noDecisions') : t('author.accepted', { percent })}</Text>
      <Text maxFontSizeMultiplier={2} style={[styles.detail, { color: palette.secondary }]}>
        {pending > 0 ? t('author.totalPending', { total, pending }) : t('author.total', { total })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pressed: { opacity: 0.6 },
  grow: { flex: 1 },
  name: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
  detail: { fontSize: 14, lineHeight: 19 },
  strong: { fontWeight: '600' },
  stats: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  percent: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  chevron: { width: 16, height: 16 },
});
