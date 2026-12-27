export interface Msg91Payload {
  type?: string;
  message?: string;
  request_id?: string;
  reqId?: string;
  accessToken?: string;
  'access-token'?: string;
}

declare global {
  interface Window {
    initSendOTP?: (config: Record<string, unknown>) => void;
    sendOtp?: (
      identifier: string,
      success?: (data: unknown) => void,
      failure?: (error: unknown) => void
    ) => void;
    verifyOtp?: (
      otp: string | number,
      success?: (data: unknown) => void,
      failure?: (error: unknown) => void,
      reqId?: string
    ) => void;
    retryOtp?: (
      channel: string | null,
      success?: (data: unknown) => void,
      failure?: (error: unknown) => void,
      reqId?: string
    ) => void;
    __nivaroLoadOtp?: () => void;
    __nivaroMsg91?: {
      onSuccess?: (data: unknown) => void;
      onFailure?: (error: unknown) => void;
    };
  }
}

const MSG91_TIMEOUT_MS = 20000;
// MSG91 widget channel ids: SMS '11', Voice '4', Email '3', WhatsApp '12'.
export const MSG91_RETRY_CHANNEL_SMS = '11';

export function extractMsg91Message(payload: unknown, fallback: string): string {
  if (!payload) return fallback;
  if (typeof payload === 'string') return payload.trim() || fallback;
  if (typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim();
    if (typeof obj.error === 'string' && obj.error.trim()) return obj.error.trim();
    if (typeof obj.reason === 'string' && obj.reason.trim()) return obj.reason.trim();
  }
  return fallback;
}

export function extractMsg91ReqId(payload: unknown): string | undefined {
  if (!payload) return undefined;
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    return trimmed && !/\s/.test(trimmed) && trimmed.length >= 6 ? trimmed : undefined;
  }
  if (typeof payload === 'object') {
    const obj = payload as Msg91Payload;
    if (obj.reqId || obj.request_id) return obj.reqId || obj.request_id;
    const msg = typeof obj.message === 'string' ? obj.message.trim() : '';
    return msg && !/\s/.test(msg) && msg.length >= 6 ? msg : undefined;
  }
  return undefined;
}

export function extractMsg91AccessToken(payload: unknown): string | undefined {
  if (!payload) return undefined;
  if (typeof payload === 'string' && payload.trim()) return payload.trim();
  if (typeof payload === 'object') {
    const obj = payload as Msg91Payload;
    return obj.accessToken || obj['access-token'] || (typeof obj.message === 'string' ? obj.message.trim() : undefined);
  }
  return undefined;
}

/** Loads MSG91's script once. Call it when a page that can send a code opens, before the person types a number. */
export function startOtpWidget(): void {
  window.__nivaroLoadOtp?.();
}

export function isMsg91Available(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.sendOtp === 'function' &&
    typeof window.verifyOtp === 'function'
  );
}

export function sendMsg91Otp(phone10: string): Promise<{ reqId?: string; raw: unknown }> {
  return new Promise((resolve, reject) => {
    if (!isMsg91Available() || typeof window.sendOtp !== 'function') {
      reject(new Error('OTP widget is not ready yet. Please try again in a moment.'));
      return;
    }

    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('OTP request timed out. Please check your network and try again.'));
    }, MSG91_TIMEOUT_MS);

    try {
      window.sendOtp(
        `91${phone10}`,
        (data) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve({ reqId: extractMsg91ReqId(data), raw: data });
        },
        (error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          reject(new Error(extractMsg91Message(error, 'Failed to send OTP via SMS.')));
        }
      );
    } catch (err) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new Error(extractMsg91Message(err, 'Failed to invoke OTP widget.')));
    }
  });
}

export function retryMsg91Otp(reqId?: string): Promise<{ reqId?: string; raw: unknown }> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof window.retryOtp !== 'function') {
      reject(new Error('OTP resend is not ready yet. Please try again.'));
      return;
    }

    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('OTP resend timed out. Please try again.'));
    }, MSG91_TIMEOUT_MS);

    try {
      // Our widget uses a custom configuration, so MSG91 requires an explicit
      // channel ('11' = SMS). Passing null fails with "Channel not provided".
      window.retryOtp(
        MSG91_RETRY_CHANNEL_SMS,
        (data) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve({ reqId: extractMsg91ReqId(data) || reqId, raw: data });
        },
        (error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          reject(new Error(extractMsg91Message(error, 'Failed to resend OTP.')));
        },
        reqId
      );
    } catch (err) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new Error(extractMsg91Message(err, 'Failed to resend OTP.')));
    }
  });
}

export function verifyMsg91Otp(otp: string, reqId?: string): Promise<{ accessToken: string; raw: unknown }> {
  return new Promise((resolve, reject) => {
    if (!isMsg91Available() || typeof window.verifyOtp !== 'function') {
      reject(new Error('OTP verification widget is unavailable.'));
      return;
    }

    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('OTP verification timed out. Please try again.'));
    }, MSG91_TIMEOUT_MS);

    try {
      window.verifyOtp(
        otp,
        (data) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          const token = extractMsg91AccessToken(data);
          if (!token) {
            reject(new Error('OTP verification did not return a valid verification token.'));
            return;
          }
          resolve({ accessToken: token, raw: data });
        },
        (error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          reject(new Error(extractMsg91Message(error, 'Invalid or expired OTP. Please try again.')));
        },
        reqId
      );
    } catch (err) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new Error(extractMsg91Message(err, 'OTP verification failed.')));
    }
  });
}
