import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
let client = null
if (url && key) {
  try { client = createClient(url, key, { auth: { detectSessionInUrl: false } }) }
  catch { /* The application presents its setup screen for an invalid URL. */ }
}
export const supabase = client
export const demoMode = !url && !key && import.meta.env.DEV

export async function checked(request) {
  const { data, error } = await request
  if (error) throw error
  return data
}

async function allRows(table) {
  const rows = []
  let cursor
  while (true) {
    let query = supabase.from(table).select('*').order('id').limit(500)
    if (cursor) query = query.gt('id', cursor)
    const batch = await checked(query)
    rows.push(...batch)
    if (batch.length < 500) return rows
    cursor = batch.at(-1).id
  }
}

export const cloudLedger = {
  async load() {
    const [transactions, planned, categories] = await Promise.all([
      allRows('transactions'), allRows('planned_expenses'), allRows('ledger_categories'),
    ])
    return { transactions, planned, categories }
  },
  async save(table, { id, ...values }, editing) {
    const source = supabase.from(table)
    if (editing) {
      await checked(source.update(values).eq('id', id).select('id').single())
    } else {
      await checked(source.upsert({ id, ...values }, {
        onConflict: table === 'ledger_categories' ? 'user_id,id' : 'id', ignoreDuplicates: true,
      }))
    }
  },
  async remove(table, id) {
    await checked(supabase.from(table).delete().eq('id', id))
  },
  async deleteCategory(id, replacement) {
    await checked(supabase.rpc('delete_ledger_category', { p_id: id, p_replacement: replacement }))
  },
  async pay(card, date) {
    await checked(supabase.rpc('record_planned_payment', { p_card_id: card.id, p_date: date }))
  },
  async move(card, category, before) {
    await checked(supabase.rpc('move_planned_expense', { p_card_id: card.id, p_category_id: category, p_before_id: before }))
  },
}
