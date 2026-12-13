import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SUPABASE_CONFIG, SupabaseService } from './supabase-service';

describe('SupabaseService', () => {
  beforeEach(() => {
    TestBed.overrideProvider(SUPABASE_CONFIG, {
      useValue: {
        supabaseUrl: 'https://example.supabase.co',
        supabasePublishableKey: 'sb_publishable_test',
      },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('rejects keys without the publishable prefix', () => {
    TestBed.overrideProvider(SUPABASE_CONFIG, {
      useValue: { supabaseUrl: 'https://example.supabase.co', supabasePublishableKey: 'invalid' },
    });

    expect(() => TestBed.inject(SupabaseService)).toThrow('publishable key');
  });

  it('accepts empty tables and only reads the ID column', async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json([]));
    vi.stubGlobal('fetch', request);

    await TestBed.inject(SupabaseService).checkConnection();

    const requests = request.mock.calls.map(([url, options]) => {
      const { pathname, search } = new URL(String(url));
      return [options?.method, pathname, search];
    });
    expect(requests).toEqual([
      ['GET', '/rest/v1/surveys', '?select=id&limit=1'],
      ['GET', '/rest/v1/questions', '?select=id&limit=1'],
    ]);
  });

  it('rejects the check if one table is inaccessible', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('/questions')
        ? Response.json({ message: 'Access denied' }, { status: 403 })
        : Response.json([]),
    );

    await expect(TestBed.inject(SupabaseService).checkConnection()).rejects.toThrow(
      'Access denied',
    );
  });
});
