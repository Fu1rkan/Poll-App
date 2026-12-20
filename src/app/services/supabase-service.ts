import { inject, Injectable, InjectionToken } from '@angular/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import type { Database } from '../models/database';

const REQUEST_TIMEOUT_MS = 30_000;

export const SUPABASE_CONFIG = new InjectionToken('Supabase config', {
  providedIn: 'root',
  factory: () => environment,
});

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient<Database>;

  /** Checks the public configuration and sets up a shared client for anonymous access. */
  constructor() {
    const { supabaseUrl, supabasePublishableKey } = inject(SUPABASE_CONFIG);
    if (!supabaseUrl || !/^sb_publishable_[\w-]+$/.test(supabasePublishableKey)) {
      throw new Error('Configure the Supabase project URL and publishable key in environment.ts.');
    }

    this.client = createClient<Database>(supabaseUrl, supabasePublishableKey, {
      db: { timeout: REQUEST_TIMEOUT_MS },
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
  }

  /** Verifies read access to both survey tables even when they are empty. */
  async checkConnection(): Promise<void> {
    await Promise.all([
      this.client.from('surveys').select('id').limit(1).throwOnError(),
      this.client.from('questions').select('id').limit(1).throwOnError(),
    ]);
  }
}
