import { bffFetch } from '../lib/bffClient';
import { newPasswordProblem } from '../lib/newPassword';
import { sendMsg91Otp, verifyMsg91Otp } from './msg91Service';
import { supabase } from './supabase';

export type AccountScope = 'customer' | 'technician' | 'admin';

export interface AccountProfile {
  fullName: string;
  username: string;
  phone: string;
  email: string;
  /** True when this account logs in with a real email address, so it also has a password. */
  emailByLink: boolean;
}

type Saved = { profile: AccountProfile };

/** Every change goes through the server, which checks it and saves it in the database. */
const post = async (body: Record<string, unknown>) =>
  (await bffFetch<Saved>('/account', { method: 'POST', body })).profile;

let lastCodeAt = 0;

export const accountService = {
  load: async (scope: AccountScope) => (await bffFetch<Saved>(`/account?scope=${scope}`)).profile,

  save: async (scope: AccountScope, changes: { fullName?: string; username?: string }) =>
    (await bffFetch<Saved>('/account', { method: 'PATCH', body: { scope, ...changes } })).profile,

  /** Sends a 6-digit SMS code and returns the id needed to check it. */
  async sendCode(phone10: string): Promise<string | undefined> {
    const wait = Math.ceil((lastCodeAt + 30_000 - Date.now()) / 1000);
    if (wait > 0) throw new Error(`Wait ${wait} seconds before asking for another code.`);
    const { reqId } = await sendMsg91Otp(phone10);
    lastCodeAt = Date.now();
    return reqId;
  },

  async changePhone(scope: AccountScope, phone: string, code: string, reqId?: string) {
    const { accessToken } = await verifyMsg91Otp(code, reqId);
    const profile = await post({ scope, action: 'phone', phone, accessToken });
    // The saved session still carries the old number until it is renewed.
    await supabase.auth.refreshSession();
    return profile;
  },

  async changeEmailWithCode(scope: AccountScope, email: string, code: string, reqId?: string) {
    const { accessToken } = await verifyMsg91Otp(code, reqId);
    return post({ scope, action: 'email', email, accessToken });
  },

  async requestEmailLink(email: string) {
    const { error } = await supabase.auth.updateUser(
      { email: email.trim().toLowerCase() },
      { emailRedirectTo: window.location.origin }
    );
    if (error) throw new Error(error.message);
  },

  async changePassword(email: string, current: string, next: string) {
    const problem = newPasswordProblem(next);
    if (problem) throw new Error(problem);
    const { error: wrong } = await supabase.auth.signInWithPassword({ email, password: current });
    if (wrong) throw new Error('The current password is not right.');
    const { error } = await supabase.auth.updateUser({ password: next });
    if (error) throw new Error(error.message);
  },

  async changePasswordWithCode(next: string, code: string, reqId?: string) {
    const problem = newPasswordProblem(next);
    if (problem) throw new Error(problem);
    const { accessToken } = await verifyMsg91Otp(code, reqId);
    return post({ scope: 'technician', action: 'password', password: next, accessToken });
  },

  deleteCustomer: () =>
    bffFetch<{ deleted: boolean }>('/account', {
      method: 'POST',
      body: { scope: 'customer', action: 'delete', confirm: 'DELETE' },
    }),
};
