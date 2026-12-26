import { supabase } from './supabase'

/** A user's own summary of a chapter or a concept (BRD 9). */
export interface Summary {
  id: string
  document_id: string
  kind: 'chapter' | 'concept'
  title: string
  start_page: number | null
  end_page: number | null
  /** Simple Markdown: "## heading", "**bold**", "- bullet" (BR-8.5) */
  content: string
  /** For chapters from the book's contents: their position in it (0, 1, 2…). Added ones: 1000 and up. */
  sort_order: number
  created_at: string
  updated_at: string
}

export type NewSummary = Pick<Summary, 'document_id' | 'kind' | 'title' | 'start_page' | 'end_page' | 'content' | 'sort_order'>
export type SummaryPatch = Partial<Pick<Summary, 'title' | 'start_page' | 'end_page' | 'content'>>

export { CUSTOM_ORDER } from './summaries-shared'

export async function listSummaries(documentId: string): Promise<Summary[]> {
  const { data, error } = await supabase
    .from('chapter_summaries')
    .select('*')
    .eq('document_id', documentId)
    .order('sort_order')
    .order('created_at')
  if (error) throw error
  return (data ?? []) as Summary[]
}

export async function createSummary(row: NewSummary): Promise<Summary> {
  const { data, error } = await supabase.from('chapter_summaries').insert(row).select().single()
  if (error) throw error
  return data as Summary
}

/** Returns the new last-edited time. */
export async function updateSummary(id: string, patch: SummaryPatch): Promise<string> {
  const updated_at = new Date().toISOString()
  const { error } = await supabase
    .from('chapter_summaries')
    .update({ ...patch, updated_at })
    .eq('id', id)
  if (error) throw error
  return updated_at
}

export async function deleteSummary(id: string) {
  const { error } = await supabase.from('chapter_summaries').delete().eq('id', id)
  if (error) throw error
}

export interface NotebookSummary extends Summary {
  book_title: string
}

/** Every summary the user has written, in every book, with the book's title (BR-7.10). */
export async function listAllSummaries(): Promise<NotebookSummary[]> {
  const { data, error } = await supabase
    .from('chapter_summaries')
    .select('*, documents(title)')
    .neq('content', '')
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => {
    const { documents, ...s } = row as Summary & { documents: { title: string } | null }
    return { ...s, book_title: documents?.title ?? 'Untitled' }
  })
}

export { edited } from './summaries-shared'
