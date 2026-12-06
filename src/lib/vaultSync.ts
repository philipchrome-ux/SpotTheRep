import { supabase } from './supabase';

export interface CloudVaultAuditPayload {
  item_title: string;
  item_url?: string;
  image_url?: string;
  listing_price_gbp?: number;
  report: any;
}

export async function fetchVaultAudits() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from('saved_audits')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function saveAuditToVault(payload: CloudVaultAuditPayload) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from('saved_audits')
    .insert({
      user_id: user.id,
      item_title: payload.item_title,
      item_url: payload.item_url || null,
      image_url: payload.image_url || null,
      listing_price_gbp: payload.listing_price_gbp ?? null,
      report: payload.report,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteAuditFromVault(auditId: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const { error } = await supabase
    .from('saved_audits')
    .delete()
    .eq('id', auditId)
    .eq('user_id', user.id);

  if (error) throw error;
}
