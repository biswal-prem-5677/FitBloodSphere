import { supabase, supabaseConfigured } from './supabaseClient.js';
import { accountDataRepository, createSupabaseTable, savedRecipeRepository } from './supabaseData.js';

function mapAuthUser(user) {
  if (!user) return null;
  const metadata = user.user_metadata ?? {};
  return {
    id: user.id,
    userId: user.id,
    email: user.email ?? '',
    emailAddress: user.email ?? '',
    firstName: metadata.first_name ?? metadata.firstName ?? '',
    lastName: metadata.last_name ?? metadata.lastName ?? '',
    profile: 'Member_c',
    createdAt: user.created_at ?? null,
  };
}

let currentUser = null;
let initFailed = !supabaseConfigured;
let initError = supabaseConfigured ? null : new Error(
  'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
);
const listeners = new Set();

function publishAuthState(event, user) {
  currentUser = mapAuthUser(user);
  const state = {
    event,
    user: currentUser,
    status: currentUser ? 'authenticated' : 'anonymous',
  };
  for (const listener of listeners) listener(state);
}

const ready = supabase
  ? supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        initFailed = true;
        initError = error;
        throw error;
      }
      publishAuthState('INITIAL_SESSION', data.session?.user ?? null);
      return currentUser;
    }).catch((error) => {
      initFailed = true;
      initError = error;
      return null;
    })
  : Promise.resolve(null);

if (supabase) {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') publishAuthState(event, null);
    else if (session?.user) publishAuthState(event, session.user);
    else if (event === 'INITIAL_SESSION') publishAuthState(event, null);
  });
}

function authUnavailable() {
  return { ok: false, error: { message: initError?.message ?? 'Supabase Auth is unavailable.' } };
}

const session = {
  ready,
  user: () => currentUser,
  subscribe(listener) {
    listeners.add(listener);
    ready.then(() => listener({
      event: 'INITIAL_SESSION',
      user: currentUser,
      status: currentUser ? 'authenticated' : 'anonymous',
    }));
    return () => listeners.delete(listener);
  },
  async login({ email, password }) {
    if (!supabase) return authUnavailable();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, error };
    publishAuthState('SIGNED_IN', data.user);
    return { ok: true, value: currentUser };
  },
  async register({ email, password }) {
    if (!supabase) return authUnavailable();
    const callbackUrl = window.location.origin + '/callback';
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: callbackUrl },
    });
    if (error) return { ok: false, error };
    if (data.session?.user) publishAuthState('SIGNED_IN', data.session.user);
    return {
      ok: true,
      value: mapAuthUser(data.user),
      requiresEmailConfirmation: !data.session,
    };
  },
  async logout() {
    if (!supabase) return authUnavailable();
    const { error } = await supabase.auth.signOut();
    if (error) return { ok: false, error };
    publishAuthState('SIGNED_OUT', null);
    return { ok: true };
  },
  async retry() {
    if (!supabase) return authUnavailable();
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      initFailed = true;
      initError = error;
      return { ok: false, error };
    }
    initFailed = false;
    initError = null;
    publishAuthState('INITIAL_SESSION', data.session?.user ?? null);
    return { ok: true };
  },
  async getUser() {
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getUser();
    if (error) return null;
    publishAuthState('USER_UPDATED', data.user);
    return currentUser;
  },
  async verifyEmail({ email, code }) {
    if (!supabase) return authUnavailable();
    const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error) return { ok: false, error };
    publishAuthState('SIGNED_IN', data.user);
    return { ok: true, value: currentUser };
  },
  async resendVerificationCode({ emailAddress, email }) {
    if (!supabase) return authUnavailable();
    const { error } = await supabase.auth.resend({ type: 'signup', email: emailAddress ?? email });
    return error ? { ok: false, error } : { ok: true };
  },
  async sendResetLink({ email }) {
    if (!supabase) return authUnavailable();
    const redirectTo = window.location.origin + '/reset-password';
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    return error ? { ok: false, error } : { ok: true };
  },
  async resetPassword({ tokenHash, token, newPassword }) {
    if (!supabase) return authUnavailable();
    if (tokenHash || token) {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        token_hash: tokenHash || token,
        type: 'recovery',
      });
      if (verifyError) return { ok: false, error: verifyError };
    }
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error };
    publishAuthState('USER_UPDATED', data.user);
    return { ok: true, value: currentUser };
  },
  async changePassword({ currentPassword, newPassword }) {
    if (!supabase) return authUnavailable();
    const { data: userResult, error: userError } = await supabase.auth.getUser();
    if (userError || !userResult.user?.email) return { ok: false, error: userError ?? new Error('Sign in again before changing your password.') };
    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email: userResult.user.email,
      password: currentPassword,
    });
    if (reauthError) return { ok: false, error: reauthError };
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { ok: false, error };
    publishAuthState('USER_UPDATED', data.user);
    return { ok: true, value: currentUser };
  },
};

Object.defineProperty(session, 'initFailed', { get: () => initFailed });
Object.defineProperty(session, 'initError', { get: () => initError });

export const sdk = {
  session,
  table: (tableName) => createSupabaseTable(tableName),
  recipes: savedRecipeRepository,
  data: accountDataRepository,
};
