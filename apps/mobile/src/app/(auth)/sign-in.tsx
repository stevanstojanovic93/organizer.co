import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import * as Linking from 'expo-linking';
import { useLocalSearchParams } from 'expo-router';

import { Button, Card, CardContent, Input, Text } from '@organizer/ui';
import { BrandLogo } from '@/components/brand-logo';
import { Screen } from '@/components/screen';
import { supabase } from '@/lib/supabase';
import { errorMessageKey } from '@/lib/errors';

const schema = z.object({ email: z.email() });
type FormValues = z.infer<typeof schema>;

export default function SignIn() {
  const { t } = useTranslation(['auth', 'errors', 'common']);
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const { control, handleSubmit, formState } = useForm<FormValues>({ defaultValues: { email: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setErrorKey(null);
    const parsed = schema.safeParse({ email: values.email.trim().toLowerCase() });
    if (!parsed.success) {
      setErrorKey('auth:invalidEmail');
      return;
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: parsed.data.email,
      options: { emailRedirectTo: Linking.createURL('auth-callback', next ? { queryParams: { next } } : undefined), shouldCreateUser: true },
    });
    if (error) setErrorKey(errorMessageKey(error));
    else setSentTo(parsed.data.email);
  });

  return (
    <Screen className="max-w-md flex-1 justify-center gap-8">
      <View className="items-center gap-5">
        <BrandLogo />
        <Text variant="h1" className="text-center text-4xl">{t('auth:title')}</Text>
      </View>

      <Card className="rounded-2xl p-5 sm:p-7">
        <CardContent className="gap-5">
          <Text variant="h2" className="text-center">{t('auth:signIn')}</Text>
          {sentTo ? (
            <View className="gap-3">
              <Text role="alert" className="rounded-xl bg-accent p-4 leading-6 text-accent-foreground">
                {t('auth:checkEmail', { email: sentTo })}
              </Text>
              <Button variant="outline" onPress={() => setSentTo(null)}>
                <Text>{t('auth:changeEmail')}</Text>
              </Button>
            </View>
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
                      aria-describedby={errorKey === 'auth:invalidEmail' ? 'email-error' : 'email-hint'}
                      value={field.value}
                      onChangeText={(value) => {
                        field.onChange(value);
                        if (errorKey) setErrorKey(null);
                      }}
                      onBlur={field.onBlur}
                      autoCapitalize="none"
                      autoComplete="email"
                      keyboardType="email-address"
                      textContentType="emailAddress"
                      invalid={errorKey === 'auth:invalidEmail'}
                      onSubmitEditing={() => void onSubmit()}
                    />
                  )}
                />
                <Text variant="muted" nativeID="email-hint">{t('auth:emailHint')}</Text>
              </View>
              {errorKey ? (
                <Text role="alert" nativeID="email-error" className="text-destructive">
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
