import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Circuit breaker state for Supabase connection failures.
 * Prevents repeated retry attempts when the service is known to be unavailable.
 */
const circuitBreaker = {
  failures: 0,
  lastFailure: 0,
  state: 'closed' as 'closed' | 'open' | 'half-open',
  threshold: 5,
  timeout: 30000, // 30 seconds
};

export const recordSupabaseFailure = () => {
  circuitBreaker.failures++;
  circuitBreaker.lastFailure = Date.now();
  if (circuitBreaker.failures >= circuitBreaker.threshold) {
    circuitBreaker.state = 'open';
  }
};

export const recordSupabaseSuccess = () => {
  circuitBreaker.failures = 0;
  circuitBreaker.state = 'closed';
};

export const isSupabaseCircuitOpen = (): boolean => {
  if (circuitBreaker.state === 'open') {
    // Check if timeout has passed to transition to half-open
    if (Date.now() - circuitBreaker.lastFailure > circuitBreaker.timeout) {
      circuitBreaker.state = 'half-open';
      return false;
    }
    return true;
  }
  return false;
};

/**
 * Checks whether valid Supabase environment variables have been supplied.
 */
export const isSupabaseConfigured = (): boolean => {
  return Boolean(
    supabaseUrl && 
    supabaseAnonKey && 
    supabaseUrl.startsWith('http') && 
    !supabaseUrl.includes('your-project-ref') &&
    supabaseAnonKey.length > 20
  );
};

/**
 * Evaluates whether Demo Mode is permitted.
 * 
 * STRICT SECURITY CONSTRAINTS:
 * 1. Must NEVER be permitted in production builds (import.meta.env.PROD).
 * 2. Must be running on localhost/127.0.0.1.
 * 3. Requires explicit opt-in via VITE_ENABLE_DEMO_MODE=true.
 */
export const isDemoModeAllowed = (): boolean => {
  if (import.meta.env.PROD) {
    return false;
  }

  if (!import.meta.env.DEV) {
    return false;
  }

  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isLocalhost = 
      hostname === 'localhost' || 
      hostname === '127.0.0.1' || 
      hostname === '::1';
    
    if (!isLocalhost) {
      return false;
    }
  }

  return import.meta.env.VITE_ENABLE_DEMO_MODE === 'true';
};

/**
 * Diagnostic status helper for the UI setup banner.
 */
export const getSupabaseConfigStatus = () => {
  return {
    isConfigured: isSupabaseConfigured(),
    url: supabaseUrl || '',
    hasKey: Boolean(supabaseAnonKey && supabaseAnonKey.length > 20),
    demoAllowed: isDemoModeAllowed(),
    circuitOpen: isSupabaseCircuitOpen(),
  };
};

/**
 * Shared Supabase Client instance.
 * Uses real credentials when configured, or a fallback client that returns explicit errors
 * instead of crashing the React tree on import.
 * Includes circuit breaker to prevent repeated retries on connection failure.
 */
export const supabase: SupabaseClient = isSupabaseConfigured()
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      // Add circuit breaker to fetch
      global: {
        fetch: async (url, options) => {
          if (isSupabaseCircuitOpen()) {
            throw new Error('Supabase circuit breaker open - service unavailable');
          }
          try {
            const response = await fetch(url, options);
            if (!response.ok && response.status >= 500) {
              recordSupabaseFailure();
            } else {
              recordSupabaseSuccess();
            }
            return response;
          } catch (error) {
            recordSupabaseFailure();
            throw error;
          }
        },
      },
    })
  : createClient(
      supabaseUrl && supabaseUrl.startsWith('http') ? supabaseUrl : 'https://placeholder.supabase.co',
      supabaseAnonKey || 'placeholder-anon-key-localhandyman',
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );





