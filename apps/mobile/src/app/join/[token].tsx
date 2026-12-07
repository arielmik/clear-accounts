import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AuthForm } from '../../components/AuthForm';
import { space, useTheme } from '../../components/theme';
import { Body, Button, Card, Loading, Screen, Title } from '../../components/ui';
import { t } from '../../i18n';
import { acceptInvite, previewInvite } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { friendlyError } from '../../lib/errors';
import { openGroup } from '../../lib/nav';

/**
 * Deep link clearaccounts://join/<token>. Si no hay sesión, primero pide ingresar.
 * Nunca une al grupo solo por abrir el link: muestra la invitación y espera que la
 * persona confirme (un link ajeno no puede meterte en un grupo sin que lo decidas).
 */
export default function Join() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { session } = useAuth();

  if (!session) {
    return (
      <Screen edges={[]}>
        <Body>{t.join.loginFirst}</Body>
        <AuthForm />
      </Screen>
    );
  }
  if (!token) {
    return (
      <Screen edges={[]}>
        <Body>{t.join.invalid}</Body>
      </Screen>
    );
  }
  return <ConfirmInvite token={token} />;
}

function ConfirmInvite({ token }: { token: string }) {
  const theme = useTheme();
  const qc = useQueryClient();
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preview = useQuery({ queryKey: ['invite-preview', token], queryFn: () => previewInvite(token), retry: false });

  async function join() {
    setJoining(true);
    setError(null);
    try {
      const groupId = await acceptInvite(token);
      await qc.invalidateQueries({ queryKey: ['groups'] });
      openGroup(groupId, 'replace');
    } catch (e) {
      setError(friendlyError(e));
      setJoining(false);
    }
  }

  function decline() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  if (preview.isLoading) {
    return (
      <Screen edges={[]}>
        <Loading />
      </Screen>
    );
  }
  if (preview.error || !preview.data) {
    return (
      <Screen edges={[]}>
        <Body>{preview.error ? friendlyError(preview.error) : t.join.invalid}</Body>
        <Button title={t.join.decline} variant="secondary" onPress={decline} />
      </Screen>
    );
  }

  const inv = preview.data;
  return (
    <Screen edges={[]}>
      <Card style={{ gap: space.sm }}>
        <Body style={{ color: theme.muted }}>{t.join.invitedBy(inv.inviter_name)}</Body>
        <Title>{inv.group_name}</Title>
        <Body style={{ color: theme.muted }}>{t.join.members(inv.member_count)}</Body>
        {inv.claim_name && !inv.already_member ? <Body>{t.join.claimAs(inv.claim_name)}</Body> : null}
      </Card>
      <View style={{ gap: space.md, marginTop: space.md }}>
        {inv.already_member ? (
          <>
            <Body>{t.join.alreadyMember}</Body>
            <Button title={t.join.openGroup} onPress={join} loading={joining} />
          </>
        ) : (
          <>
            <Body style={{ color: theme.muted }}>{t.join.trustHint}</Body>
            {error ? <Body style={{ color: theme.negative }}>{error}</Body> : null}
            <Button title={t.join.accept} onPress={join} loading={joining} />
            <Button title={t.join.decline} variant="secondary" onPress={decline} disabled={joining} />
          </>
        )}
      </View>
    </Screen>
  );
}
