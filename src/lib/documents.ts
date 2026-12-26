import { supabase } from './supabase'

export const MAX_FILE_BYTES = 50 * 1048576 // BR-3.6

export interface DocumentRow {
  id: string
  user_id: string
  title: string
  storage_path: string
  size_bytes: number
  page_count: number | null
  fingerprint: string | null
  thumbnail: string | null
  created_at: string
  last_opened_at: string | null
}

export interface LibraryItem extends DocumentRow {
  progress_page: number | null
}

export async function listLibrary(): Promise<LibraryItem[]> {
  const [{ data: docs, error }, { data: progress }] = await Promise.all([
    supabase
      .from('documents')
      .select('*')
      .order('last_opened_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false }),
    supabase.from('reading_progress').select('document_id, page'),
  ])
  if (error) throw error
  const byDoc = new Map((progress ?? []).map((p) => [p.document_id as string, p.page as number]))
  return (docs as DocumentRow[]).map((d) => ({ ...d, progress_page: byDoc.get(d.id) ?? null }))
}

export async function uploadDocument(file: File, userId: string): Promise<void> {
  if (file.type && file.type !== 'application/pdf') throw new Error(`${file.name} is not a PDF.`)
  if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is larger than 50 MB.`)

  const buffer = await file.arrayBuffer()
  let pageCount: number | null = null
  let fingerprint: string | null = null
  let thumbnail: string | null = null
  try {
    // The PDF engine is large, so it loads only when a book is uploaded or opened (BR-2.6)
    const { closePdf, loadPdf, renderThumbnail } = await import('./pdf')
    const pdf = await loadPdf(buffer)
    pageCount = pdf.numPages
    fingerprint = pdf.fingerprints[0]
    thumbnail = await renderThumbnail(pdf)
    closePdf(pdf)
  } catch {
    throw new Error(`${file.name} could not be read as a PDF.`)
  }

  const id = crypto.randomUUID()
  const storagePath = `${userId}/${id}.pdf`
  const title = file.name.replace(/\.pdf$/i, '')

  // Insert the row first: the database enforces the storage limit here (BR-3.5)
  const { error: insertError } = await supabase.from('documents').insert({
    id,
    title,
    storage_path: storagePath,
    size_bytes: file.size,
    page_count: pageCount,
    fingerprint,
    thumbnail,
  })
  if (insertError) throw new Error(insertError.message)

  const { error: uploadError } = await supabase.storage
    .from('pdfs')
    .upload(storagePath, file, { contentType: 'application/pdf' })
  if (uploadError) {
    await supabase.from('documents').delete().eq('id', id)
    throw new Error(uploadError.message)
  }
}

export async function renameDocument(id: string, title: string) {
  const { error } = await supabase.from('documents').update({ title }).eq('id', id)
  if (error) throw error
}

export async function deleteDocument(doc: DocumentRow) {
  await supabase.storage.from('pdfs').remove([doc.storage_path])
  const { error } = await supabase.from('documents').delete().eq('id', doc.id) // annotations cascade (BR-3.4)
  if (error) throw error
}

export async function getDocument(id: string): Promise<DocumentRow> {
  const { data, error } = await supabase.from('documents').select('*').eq('id', id).single()
  if (error) throw error
  return data as DocumentRow
}

export async function downloadPdf(doc: DocumentRow): Promise<ArrayBuffer> {
  const { data, error } = await supabase.storage.from('pdfs').download(doc.storage_path)
  if (error) throw error
  return data.arrayBuffer()
}

export async function markOpened(id: string) {
  await supabase.from('documents').update({ last_opened_at: new Date().toISOString() }).eq('id', id)
}

export async function getProgress(documentId: string): Promise<{ page: number; position: number } | null> {
  const { data } = await supabase
    .from('reading_progress')
    .select('page, position')
    .eq('document_id', documentId)
    .maybeSingle()
  return data
}

export async function saveProgress(userId: string, documentId: string, page: number, position: number) {
  await supabase
    .from('reading_progress')
    .upsert({ user_id: userId, document_id: documentId, page, position, updated_at: new Date().toISOString() })
}
