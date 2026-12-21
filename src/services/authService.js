import { supabase } from './supabase.js'

export async function signInWithPassword(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data.session
}

export async function signUpWithPassword(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) throw error
  // When "Confirm email" is enabled in Supabase, signUp returns a user but no
  // session — the caller can detect that and show a "check your inbox" hint.
  return { session: data.session, user: data.user }
}

// Emails a reset link that lands on redirectTo (#/reset-password). Supabase
// doesn't say whether the email has an account, so neither do we.
export async function requestPasswordReset(email, redirectTo) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
  if (error) throw error
}

// The reset link's token_hash (only present with the custom email template,
// see docs on ResetPasswordPage) signs the user in from any browser.
export async function verifyRecoveryToken(tokenHash) {
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' })
  if (error) throw error
  return data.session
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
}

export async function signInWithGoogle(redirectTo) {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo }
  })
  if (error) throw error
  // On success the browser navigates away to Google's consent screen, so
  // there's no session to return here — onAuthChange picks it up on redirect back.
}

export async function signInWithDiscord(redirectTo) {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'discord',
    options: { redirectTo }
  })
  if (error) throw error
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session
}

export function onAuthChange(callback) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback(session, event)
  })
  return data.subscription
}
