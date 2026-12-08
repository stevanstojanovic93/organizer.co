import { CancelButton } from '@/components/cancel-button';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

import { Button, Card, CardContent, Input, Text } from '@organizer/ui';
import { BrandLogo } from '@/components/brand-logo';
import { HeaderFrame, PageTitle, Screen } from '@/components/screen';
import { supabase } from '@/lib/supabase';
import { addAccount, requestAccountCode, requestGoogleAccount } from '@/lib/accounts';
import { errorMessageKey } from '@/lib/errors';
import { safeNext } from '@/lib/next-path';

const schema = z.object({ email: z.email() });
type FormValues = z.infer<typeof schema>;

export function EmailSignIn({ onClose }: { onClose?: () => void }) {
  const adding = !!onClose;
  const { t } = useTranslation(['auth', 'errors', 'common']);
  const { next, oauthError } = useLocalSearchParams<{ next?: string; oauthError?: string }>();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(oauthError === '1' ? 'auth:oauthError' : null);
  const [signingInWithGoogle, setSigningInWithGoogle] = useState(false);
  const { control, handleSubmit, formState } = useForm<FormValues>({ defaultValues: { email: '' } });

  const signInWithGoogle = async () => {
    if (signingInWithGoogle || formState.isSubmitting) return;
    setErrorKey(null);
    setSigningInWithGoogle(true);
    try {
      const queryParams = { oauth: '1', next: adding ? '/profile' : safeNext(next), ...(adding ? { addAccount: '1' } : {}) };
      const redirectTo = Linking.createURL('auth-callback', { queryParams });
      const native = Platform.OS !== 'web';
      const { data, error } = adding ? await requestGoogleAccount(redirectTo) : await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: native },
      });
      if (error || !data.url) throw error ?? new Error('Missing OAuth URL');
      if (!native) return;

      const result = await WebBrowser.openAuthSessionAsync(data.url, Linking.createURL('auth-callback'));
      // Android routes the deep link directly. iOS returns it to the browser session.
      if (result.type === 'success' && Platform.OS === 'ios') {
        const code = Linking.parse(result.url).queryParams?.code;
        router.replace({
          pathname: '/auth-callback',
          params: { ...queryParams, ...(typeof code === 'string' ? { code } : {}) },
        });
      }
    } catch {
      setErrorKey('auth:oauthError');
    } finally {
      setSigningInWithGoogle(false);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (signingInWithGoogle) return;
    setErrorKey(null);
    const parsed = schema.safeParse({ email: values.email.trim().toLowerCase() });
    if (!parsed.success) {
      setErrorKey('auth:invalidEmail');
      return;
    }
    try {
      const { error } = adding
        ? await requestAccountCode(parsed.data.email)
        : await supabase.auth.signInWithOtp({
          email: parsed.data.email,
          options: { emailRedirectTo: Linking.createURL('auth-callback', next ? { queryParams: { next } } : undefined), shouldCreateUser: true },
        });
      if (error) throw error;
      setCode('');
      setSentTo(parsed.data.email);
    } catch (error) {
      setErrorKey(errorMessageKey(error));
    }
  });

  const verifyCode = async () => {
    if (!sentTo || !code || verifying || formState.isSubmitting) return;
    setErrorKey(null);
    setVerifying(true);
    try {
      if (adding) {
        await addAccount(sentTo, code);
        onClose?.();
        return;
      }
      const { error } = await supabase.auth.verifyOtp({ email: sentTo, token: code, type: 'email' });
      if (error) setErrorKey(error.code === 'otp_expired' ? 'auth:invalidCode' : errorMessageKey(error));
    } catch (error) {
      const expired = error instanceof Error && 'code' in error && error.code === 'otp_expired';
      setErrorKey(expired ? 'auth:invalidCode' : adding ? 'auth:accountError' : errorMessageKey(error));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Screen className="max-w-md flex-1 justify-center gap-8">
      <HeaderFrame className="items-center gap-5 p-6 sm:p-8">
        <BrandLogo />
        <PageTitle className="text-center">{t(adding ? 'auth:addAccount' : 'auth:title')}</PageTitle>
      </HeaderFrame>

      <Card className="rounded-lg p-5 sm:p-7">
        <CardContent className="gap-6">
          {!adding ? <Text variant="h2" className="text-center">{t('auth:signIn')}</Text> : null}
          {sentTo ? (
            <View className="gap-3">
              <Text role="alert" className="rounded-lg bg-accent p-4 leading-6 text-accent-foreground">
                {t('auth:checkEmail', { email: sentTo })}
              </Text>
              <Text variant="label" nativeID="code-label">{t('auth:code')}</Text>
              <Input
                aria-labelledby="code-label"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                keyboardType="number-pad"
                value={code}
                maxLength={10}
                onChangeText={(value) => {
                  setCode(value.replace(/\D/g, ''));
                  setErrorKey(null);
                }}
                onSubmitEditing={() => void verifyCode()}
              />
              {errorKey ? <Text role="alert" className="text-destructive">{t(errorKey)}</Text> : null}
              <Button className="mt-3" onPress={() => void verifyCode()} loading={verifying} disabled={!code || formState.isSubmitting}>
                <Text>{t(adding ? 'auth:addAccount' : 'auth:signIn')}</Text>
              </Button>
              <Button variant="outline" onPress={() => void onSubmit()} loading={formState.isSubmitting} disabled={verifying}>
                <Text>{t('auth:resendCode')}</Text>
              </Button>
              <Button variant="ghost" disabled={verifying || formState.isSubmitting} onPress={() => {
                setCode('');
                setErrorKey(null);
                setSentTo(null);
              }}>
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
              <Button onPress={() => void onSubmit()} loading={formState.isSubmitting} disabled={signingInWithGoogle}>
                <Text>{t('auth:sendCode')}</Text>
              </Button>
              <Button
                variant="outline"
                disabled={formState.isSubmitting || signingInWithGoogle}
                loading={signingInWithGoogle}
                onPress={() => void signInWithGoogle()}
              >
                <Text>{t('auth:continueWithGoogle')}</Text>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
      {adding ? (
        <CancelButton className="self-center" variant="ghost" disabled={verifying || formState.isSubmitting || signingInWithGoogle} onPress={onClose} />
      ) : null}
    </Screen>
  );
}
