import { supabase } from './supabase'
import type { Highlight, NewHighlight } from './highlightColors'

export type { Highlight, NewHighlight } from './highlightColors'

/** All of the signed-in user's highlights in one book, in reading order. */
export async function listHighlights(documentId: string): Promise<Highlight[]> {
  const { data, error } = await supabase
    .from('highlights')
    .select('*')
    .eq('document_id', documentId)
    .order('page')
    .order('created_at')
  if (error) throw error
  return (data ?? []) as Highlight[]
}

export async function createHighlights(rows: NewHighlight[]): Promise<Highlight[]> {
  const { data, error } = await supabase.from('highlights').insert(rows).select()
  if (error) throw error
  return (data ?? []) as Highlight[]
}

export async function updateHighlight(id: string, patch: Partial<Pick<Highlight, 'color' | 'comment'>>) {
  const { error } = await supabase
    .from('highlights')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function deleteHighlight(id: string) {
  const { error } = await supabase.from('highlights').delete().eq('id', id)
  if (error) throw error
}
