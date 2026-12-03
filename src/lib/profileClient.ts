import { supabase } from './supabase';

/**
 * profiles.display_name is the app-facing name (plaza authors, account menu).
 * Author: Mike
 */

export function fallbackDisplayName(input: {
  email?: string | null;
  fullName?: string | null;
  name?: string | null;
}) {
  return (
    input.fullName?.trim()
    || input.name?.trim()
    || input.email?.split('@')[0]
    || 'Account'
  );
}

export async function loadOwnDisplayName(userId: string): Promise<string | null> {
  if (!supabase) {
    return null;
  }
  const { data, error } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    throw new Error(error.message);
  }
  const name = typeof data?.display_name === 'string' ? data.display_name.trim() : '';
  return name || null;
}

export async function updateOwnDisplayName(nextName: string): Promise<string> {
  if (!supabase) {
    throw new Error('未配置登录服务');
  }
  const cleaned = nextName.trim();
  if (!cleaned) {
    throw new Error('名称不能为空');
  }
  if (cleaned.length > 64) {
    throw new Error('名称过长');
  }

  const { data, error } = await supabase.rpc('update_own_display_name', {
    next_name: cleaned,
  });
  if (error) {
    throw new Error(error.message);
  }
  if (typeof data !== 'string' || !data.trim()) {
    throw new Error('更新名称失败');
  }
  return data.trim();
}
