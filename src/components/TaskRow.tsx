import { useData } from '../lib/data'
import { fmtDay, fmtMinutes } from '../lib/dates'
import type { PlanTask, Section } from '../lib/types'
import type { SessionDraft } from './SessionForm'
import { useSave } from './ui'

interface Props {
  task: PlanTask
  section: Section
  showDate?: boolean
  onLog: (d: SessionDraft) => void
  onStart?: () => void
}

/** Ticking a task logs its planned time in one tap. Tapping the name opens the form to adjust it. */
export function TaskRow({ task, section, showDate, onLog, onStart }: Props) {
  const d = useData()
  const save = useSave()
  const name = d.areaName(task.area_id)
  const session = d.sessions.find((s) => s.task_id === task.id)
  const future = task.task_date > d.today
  const draft: SessionDraft = session ?? { section, area_id: task.area_id, minutes: task.planned_minutes, task_id: task.id }

  const toggle = () =>
    save.run(async () => {
      if (!task.done) await d.saveSession({ section, area_id: task.area_id, session_date: d.today, minutes: task.planned_minutes, score: null, task_id: task.id })
      else if (session) await d.deleteSession(session)
    })
  // Undoing would discard a score the user typed in, so that goes through the edit form instead.
  const locked = task.done && (!session || session.score !== null)

  return (
    <li className="py-2">
      <div className="flex items-center gap-3">
        <label className="flex size-11 shrink-0 items-center justify-center">
          <input type="checkbox" className="size-6 accent-brand" checked={task.done} disabled={save.busy || locked} onChange={toggle} aria-label={`Mark ${name} done`} />
        </label>
        <button type="button" className="min-h-11 min-w-0 flex-1 text-left" onClick={() => onLog(draft)}>
          <span className={`block font-semibold ${task.done ? 'text-soft line-through' : ''}`}>{name}</span>
          <span className="block text-sm text-soft">
            {showDate && `${fmtDay(task.task_date)}, `}{section} {task.kind}, {fmtMinutes(task.planned_minutes)}
            {session?.score != null && `, scored ${session.score}%`}
          </span>
        </button>
        {onStart && !task.done && !future && <button type="button" className="btn-quiet shrink-0" onClick={onStart} aria-label={`Start timer for ${name}`}>Start</button>}
      </div>
      {save.error && <p className="pl-14 text-sm text-red">{save.error}</p>}
    </li>
  )
}
