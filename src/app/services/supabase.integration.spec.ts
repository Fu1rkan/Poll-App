import { TestBed } from '@angular/core/testing';
import { SupabaseService } from './supabase-service';

it('can read surveys and questions from the configured Supabase project', async () => {
  const service = TestBed.inject(SupabaseService);

  await expect(service.checkConnection()).resolves.toBeUndefined();
}, 15000);
