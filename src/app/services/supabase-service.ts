import { inject, Injectable, InjectionToken } from '@angular/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import type { Database } from '../models/database';

export const SUPABASE_CONFIG = new InjectionToken('Supabase config', {
  providedIn: 'root',
  factory: () => environment,
});

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly client: SupabaseClient<Database>;

  constructor() {
    const { supabaseUrl, supabasePublishableKey } = inject(SUPABASE_CONFIG);
    if (!supabaseUrl || !/^sb_publishable_[\w-]+$/.test(supabasePublishableKey)) {
      throw new Error('Configure the Supabase project URL and publishable key in environment.ts.');
    }

    this.client = createClient<Database>(supabaseUrl, supabasePublishableKey, {
      db: { timeout: 30_000 },
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
  }

  async checkConnection(): Promise<void> {
    await Promise.all([
      this.client.from('surveys').select('id').limit(1).throwOnError(),
      this.client.from('questions').select('id').limit(1).throwOnError(),
    ]);
  }
}
