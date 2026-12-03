import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const runIntegration =
  process.env.RUN_SUPABASE_STORAGE_INTEGRATION === '1';

describe.runIf(runIntegration)('user-assets Storage access', () => {
  const bucket = 'user-assets';
  const password = `Test-${randomUUID()}!aA1`;
  let admin: SupabaseClient | null = null;
  let anonymous!: SupabaseClient;
  let userAClient!: SupabaseClient;
  let userBClient!: SupabaseClient;
  let userA: User | null = null;
  let userB: User | null = null;
  let pathA = '';
  let pathB = '';

  beforeAll(async () => {
    if (process.env.SUPABASE_STORAGE_TEST_PROJECT !== '1') {
      throw new Error(
        'Set SUPABASE_STORAGE_TEST_PROJECT=1 only for a disposable test project.',
      );
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !publishableKey || !serviceRoleKey) {
      throw new Error('Supabase Storage integration environment is incomplete.');
    }

    const clientOptions = {
      auth: { autoRefreshToken: false, persistSession: false },
    };
    const adminClient = createClient(url, serviceRoleKey, clientOptions);
    admin = adminClient;
    anonymous = createClient(url, publishableKey, clientOptions);

    const createUser = async (label: string) => {
      const email = `storage-${label}-${randomUUID()}@example.test`;
      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error || !data.user) {
        throw error ?? new Error(`Failed to create ${label}`);
      }
      const client = createClient(url, publishableKey, clientOptions);
      const signIn = await client.auth.signInWithPassword({ email, password });
      if (signIn.error) {
        throw signIn.error;
      }
      return { client, user: data.user };
    };

    ({ client: userAClient, user: userA } = await createUser('a'));
    ({ client: userBClient, user: userB } = await createUser('b'));
    if (!userA || !userB) {
      throw new Error('Storage integration users were not created.');
    }
    pathA = `${userA.id}/${randomUUID()}.png`;
    pathB = `${userB.id}/${randomUUID()}.png`;

    for (const [client, path] of [
      [userAClient, pathA],
      [userBClient, pathB],
    ] as const) {
      const { error } = await client.storage
        .from(bucket)
        .upload(path, new Uint8Array([137, 80, 78, 71]), {
          contentType: 'image/png',
          upsert: false,
        });
      if (error) {
        throw error;
      }
    }
  });

  afterAll(async () => {
    if (admin) {
      if (pathA || pathB) {
        await admin.storage.from(bucket).remove([pathA, pathB].filter(Boolean));
      }
      if (userA) {
        await admin.auth.admin.deleteUser(userA.id);
      }
      if (userB) {
        await admin.auth.admin.deleteUser(userB.id);
      }
    }
  });

  it('does not let anonymous clients enumerate objects', async () => {
    const { data, error } = await anonymous.storage.from(bucket).list('', {
      limit: 100,
    });
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('lets a user list only their own folder', async () => {
    const own = await userAClient.storage.from(bucket).list(userA!.id);
    expect(own.error).toBeNull();
    expect(own.data?.map((item) => item.name)).toContain(pathA.split('/')[1]);

    const other = await userAClient.storage.from(bucket).list(userB!.id);
    expect(other.error).toBeNull();
    expect(other.data).toEqual([]);
  });

  it('lets an anonymous client download a known exact path', async () => {
    const { data } = anonymous.storage.from(bucket).getPublicUrl(pathA);
    const response = await fetch(data.publicUrl);
    expect(response.ok).toBe(true);
  });
});
