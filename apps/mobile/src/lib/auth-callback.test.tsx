import { render, waitFor } from '@testing-library/react-native';
import { useLinkingURL } from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { Platform } from 'react-native';

import AuthCallback from '../app/auth-callback';
import { finishGoogleAccount } from './accounts';
import { supabase } from './supabase';

jest.mock('./accounts', () => ({ finishGoogleAccount: jest.fn() }));
jest.mock('expo-linking', () => ({ useLinkingURL: jest.fn() }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('@/components/loading-screen', () => ({ LoadingScreen: () => null }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      exchangeCodeForSession: jest.fn(),
      getSession: jest.fn(),
      setSession: jest.fn(),
    },
  },
}));

const params = jest.mocked(useLocalSearchParams);
const exchangeCode = jest.mocked(supabase.auth.exchangeCodeForSession);
const getSession = jest.mocked(supabase.auth.getSession);
const invitePath = '/invite/example';
const signedIn = { data: { session: { access_token: 'session' } } };

beforeEach(() => {
  jest.resetAllMocks();
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.mocked(useLinkingURL).mockReturnValue(null);
});

afterEach(() => jest.restoreAllMocks());

it('exchanges the native OAuth code and resumes the invitation', async () => {
  params.mockReturnValue({ oauth: '1', code: 'oauth-code', next: invitePath });
  exchangeCode.mockResolvedValue(signedIn as Awaited<ReturnType<typeof exchangeCode>>);

  render(<AuthCallback />);

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(invitePath));
  expect(exchangeCode).toHaveBeenCalledTimes(1);
  expect(exchangeCode).toHaveBeenCalledWith('oauth-code');
});

it('uses the session already obtained by the web client', async () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  params.mockReturnValue({ oauth: '1', code: 'oauth-code', next: invitePath });
  getSession.mockResolvedValue(signedIn as Awaited<ReturnType<typeof getSession>>);

  render(<AuthCallback />);

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(invitePath));
  expect(exchangeCode).not.toHaveBeenCalled();
});

it('returns to sign-in with the original destination on provider failure', async () => {
  params.mockReturnValue({ oauth: '1', next: invitePath });

  render(<AuthCallback />);

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith({
    pathname: '/(auth)/sign-in',
    params: { next: invitePath, oauthError: '1' },
  }));
});

it('returns to sign-in when the OAuth code exchange fails', async () => {
  params.mockReturnValue({ oauth: '1', code: 'expired-code', next: 'https://example.com' });
  exchangeCode.mockResolvedValue({ data: { session: null } } as Awaited<ReturnType<typeof exchangeCode>>);

  render(<AuthCallback />);

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith({
    pathname: '/(auth)/sign-in',
    params: { next: '/', oauthError: '1' },
  }));
});

it('still exchanges a code from an email link', async () => {
  params.mockReturnValue({ code: 'email-code', next: invitePath });
  exchangeCode.mockResolvedValue(signedIn as Awaited<ReturnType<typeof exchangeCode>>);

  render(<AuthCallback />);

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(invitePath));
  expect(exchangeCode).toHaveBeenCalledWith('email-code');
});

it('still opens server-sent invitations with fragment tokens', async () => {
  params.mockReturnValue({ next: invitePath });
  jest.mocked(useLinkingURL).mockReturnValue('organizer://auth-callback#access_token=access&refresh_token=refresh');
  jest.mocked(supabase.auth.setSession).mockResolvedValue(
    signedIn as Awaited<ReturnType<typeof supabase.auth.setSession>>,
  );

  render(<AuthCallback />);

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith(invitePath));
  expect(supabase.auth.setSession).toHaveBeenCalledWith({ access_token: 'access', refresh_token: 'refresh' });
});

it('activates the additional Google account through the saved-account flow', async () => {
  params.mockReturnValue({ oauth: '1', addAccount: '1', code: 'additional-account-code' });
  jest.mocked(finishGoogleAccount).mockResolvedValue(undefined);
  render(<AuthCallback />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/profile'));
  expect(finishGoogleAccount).toHaveBeenCalledWith('additional-account-code');
  expect(exchangeCode).not.toHaveBeenCalled();
});
