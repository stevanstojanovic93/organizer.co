import { useState } from 'react';
import { Image, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import * as Linking from 'expo-linking';
import { useLocalSearchParams } from 'expo-router';

import { Button, Card, CardContent, Input, Text } from '@organizer/ui';
import { Screen } from '@/components/screen';
import { supabase } from '@/lib/supabase';
import { errorMessageKey } from '@/lib/errors';
import { useTheme } from '@/providers/theme-provider';

const schema = z.object({ email: z.email() });
type FormValues = z.infer<typeof schema>;

export default function SignIn() {
  const { t } = useTranslation(['auth', 'errors', 'common']);
  const { scheme } = useTheme();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [sent, setSent] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<FormValues>({ defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setErrorKey(null);
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      setErrorKey('errors:invalidDetails');
      return;
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: parsed.data.email.trim().toLowerCase(),
      options: { emailRedirectTo: Linking.createURL('auth-callback', next ? { queryParams: { next } } : undefined), shouldCreateUser: true },
    });
    if (error) setErrorKey(errorMessageKey(error));
    else setSent(true);
  });

  return (
    <Screen className="flex-1 justify-center">
      <View className="gap-2">
        <Image
          source={
            scheme === 'dark'
              ? require('../../../assets/branding/full-circle-dark.png')
              : require('../../../assets/branding/full-circle-light.png')
          }
          style={{ width: 80, height: 80, marginBottom: 8 }}
          resizeMode="contain"
          accessible={false}
        />
        <Text variant="h1">{t('auth:title')}</Text>
        <Text variant="lead">{t('auth:subtitle')}</Text>
      </View>

      <Card>
        <CardContent className="gap-4">
          {sent ? (
            <Text role="alert">{t('auth:checkEmail')}</Text>
          ) : (
            <>
              <View className="gap-2">
                <Text variant="label" nativeID="email-label">
                  {t('auth:email')}
                </Text>
                <Controller
                  control={control}
                  name="email"
                  render={({ field }) => (
                    <Input
                      aria-labelledby="email-label"
                      value={field.value}
                      onChangeText={field.onChange}
                      onBlur={field.onBlur}
                      autoCapitalize="none"
                      autoComplete="email"
                      keyboardType="email-address"
                      textContentType="emailAddress"
                      invalid={errorKey === 'errors:invalidDetails'}
                      onSubmitEditing={() => void onSubmit()}
                    />
                  )}
                />
              </View>
              {errorKey ? (
                <Text role="alert" className="text-destructive">
                  {t(errorKey)}
                </Text>
              ) : null}
              <Button onPress={() => void onSubmit()} loading={formState.isSubmitting}>
                <Text>{t('auth:sendMagicLink')}</Text>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </Screen>
  );
}
