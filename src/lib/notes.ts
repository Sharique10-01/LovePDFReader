import { supabase } from './supabase'
import type { NewStickyNote, StickyNote } from './noteColors'

export type { NewStickyNote, StickyNote } from './noteColors'

/** The signed-in user's sticky notes in one book, in reading order. */
export async function listNotes(documentId: string): Promise<StickyNote[]> {
  const { data, error } = await supabase
    .from('sticky_notes')
    .select('*')
    .eq('document_id', documentId)
    .order('page')
    .order('created_at')
  if (error) throw error
  return (data ?? []) as StickyNote[]
}

export async function createNote(row: NewStickyNote): Promise<StickyNote> {
  let { data, error } = await supabase.from('sticky_notes').insert(row).select().single()
  // Database without migration 0004 yet: save the note without its chapter rather than not at all
  if (error && /chapter/i.test(error.message) && 'chapter' in row) {
    const { chapter: _omit, ...rest } = row
    void _omit
    ;({ data, error } = await supabase.from('sticky_notes').insert(rest).select().single())
  }
  if (error) throw error
  return data as StickyNote
}

export type NotePatch = Partial<Pick<StickyNote, 'color' | 'header' | 'body' | 'note_pos' | 'anchor' | 'folded'>>

export async function updateNote(id: string, patch: NotePatch) {
  const { error } = await supabase
    .from('sticky_notes')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

export async function deleteNote(id: string) {
  const { error } = await supabase.from('sticky_notes').delete().eq('id', id)
  if (error) throw error
}

export interface NotebookNote extends StickyNote {
  book_title: string
}

/** Every sticky note the user has made, in every book, with the book's title (BR-7.9). */
export async function listAllNotes(): Promise<NotebookNote[]> {
  const { data, error } = await supabase
    .from('sticky_notes')
    .select('*, documents(title)')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => {
    const { documents, ...n } = row as StickyNote & { documents: { title: string } | null }
    return { ...n, book_title: documents?.title ?? 'Untitled' }
  })
}
