import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import reference from '../data/reference.json'
import type { Reference } from './types'

type Row = { id: string }
export type UserTable = 'profiles' | 'section_plans' | 'plan_tasks' | 'study_sessions' | 'exam_attempts' | 'weekly_tips'

export interface Store {
  list<T extends Row>(table: UserTable): Promise<T[]>
  insert<T extends Row>(table: UserTable, rows: Partial<T>[]): Promise<T[]>
  update<T extends Row>(table: UserTable, id: string, patch: Partial<T>): Promise<void>
  remove(table: UserTable, ids: string[]): Promise<void>
  reference(): Promise<Reference>
  /** Asks the server for this week's AI tip. */
  requestTip(): Promise<string | null>
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null

/** Without Supabase settings, local development uses browser storage and skips login. */
export const isPreview = !supabase && process.env.NODE_ENV === 'development'

const PAGE = 1000
const chunks = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, (i + 1) * n))

function remote(db: SupabaseClient): Store {
  // Supabase returns at most 1,000 rows per request, so read in pages.
  const all = async (table: string) => {
    const rows: unknown[] = []
    for (;;) {
      const { data, error } = await db.from(table).select('*').order('id').range(rows.length, rows.length + PAGE - 1)
      if (error) throw error
      rows.push(...data)
      if (data.length < PAGE) return rows
    }
  }
  return {
    list: async <T,>(table: UserTable) => (await all(table)) as T[],
    insert: async <T,>(table: UserTable, rows: Partial<T>[]) => {
      if (!rows.length) return []
      const { data, error } = await db.from(table).insert(rows as never).select()
      if (error) throw error
      return data as T[]
    },
    update: async (table, id, patch) => {
      const { error } = await db.from(table).update(patch as never).eq('id', id)
      if (error) throw error
    },
    remove: async (table, ids) => {
      for (const part of chunks(ids, 100)) {
        const { error } = await db.from(table).delete().in('id', part)
        if (error) throw error
      }
    },
    reference: async () => {
      const [blueprint_areas, state_rules, exam_windows, score_releases] = await Promise.all(
        ['blueprint_areas', 'state_rules', 'exam_windows', 'score_releases'].map(all),
      )
      return { blueprint_areas, state_rules, exam_windows, score_releases } as Reference
    },
    requestTip: async () => {
      const { data } = await db.auth.getSession()
      if (!data.session) return null
      const res = await fetch('/api/tip', { method: 'POST', headers: { authorization: `Bearer ${data.session.access_token}` } })
      if (!res.ok) throw new Error(`Tip request failed (${res.status})`)
      return ((await res.json()) as { tip: string | null }).tip
    },
  }
}

function local(): Store {
  const read = (t: UserTable): Row[] => JSON.parse(localStorage.getItem('passplan.' + t) ?? '[]')
  const write = (t: UserTable, rows: Row[]) => localStorage.setItem('passplan.' + t, JSON.stringify(rows))
  return {
    list: async <T,>(t: UserTable) => read(t) as T[],
    insert: async <T,>(t: UserTable, rows: Partial<T>[]) => {
      const added = rows.map((r) => ({ id: crypto.randomUUID(), ...r }))
      write(t, [...read(t), ...added])
      return added as T[]
    },
    update: async (t, id, patch) => write(t, read(t).map((r) => (r.id === id ? { ...r, ...patch } : r))),
    remove: async (t, ids) => {
      write(t, read(t).filter((r) => !ids.includes(r.id)))
      // Mirror the database's cascading rules.
      if (t === 'section_plans') {
        const tasks = read('plan_tasks') as (Row & { plan_id: string })[]
        await local().remove('plan_tasks', tasks.filter((x) => ids.includes(x.plan_id)).map((x) => x.id))
      }
      if (t === 'plan_tasks') {
        const sessions = read('study_sessions') as (Row & { task_id: string | null })[]
        write('study_sessions', sessions.map((s) => (s.task_id && ids.includes(s.task_id) ? { ...s, task_id: null } : s)))
      }
    },
    reference: async () => reference as Reference,
    requestTip: async () => null,
  }
}

export const store: Store = supabase ? remote(supabase) : local()
