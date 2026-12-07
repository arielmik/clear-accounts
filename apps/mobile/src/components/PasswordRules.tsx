import { Text, View } from 'react-native';
import { t } from '../i18n';
import { passwordChecks } from '../lib/password';
import { useTheme } from './theme';

/** Lista de requisitos de una contraseña nueva, tildándose a medida que se cumplen. */
export function PasswordRules({ password }: { password: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 2 }}>
      {passwordChecks(password).map(({ rule, ok }) => (
        <Text key={rule} style={{ color: ok ? theme.positive : theme.muted, fontSize: 13 }}>
          {ok ? '✓' : '·'} {t.auth.passwordRules[rule]}
        </Text>
      ))}
    </View>
  );
}
