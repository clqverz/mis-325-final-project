import { useState } from 'react'
import { PlanFields } from '../components/PlanForm'
import { emptyProfile, JourneyFields, TimeFields } from '../components/ProfileFields'
import { Form, Notice, useSave } from '../components/ui'
import { useData } from '../lib/data'

const TITLES = ['Where are you headed?', 'When can you study?', 'Plan your first exam']

/** The profile is saved after step 2, so leaving at step 3 loses nothing. */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const d = useData()
  const [step, setStep] = useState(0)
  const [profile, setProfile] = useState(emptyProfile)
  const save = useSave()
  const hasTime = profile.hours.some((h) => h > 0)

  return (
    <main className="mx-auto max-w-lg px-4 py-8">
      <p className="font-bold text-brand">PassPlan</p>
      <p className="mt-6 text-sm text-soft">Step {step + 1} of 3</p>
      <h1 className="mb-5 text-3xl">{TITLES[step]}</h1>
      <div className="card">
        {step === 0 && (
          <Form onSubmit={() => setStep(1)}>
            <JourneyFields value={profile} onChange={setProfile} />
            <button className="btn-primary w-full">Continue</button>
          </Form>
        )}
        {step === 1 && (
          <Form onSubmit={async () => { if (await save.run(() => d.saveProfile(profile))) setStep(2) }}>
            <TimeFields value={profile} onChange={setProfile} />
            {save.error && <Notice tone="red">{save.error}</Notice>}
            <button className="btn-primary w-full" disabled={save.busy || !hasTime}>Continue</button>
            <button type="button" className="btn w-full text-soft" onClick={() => setStep(0)}>Back</button>
          </Form>
        )}
        {step === 2 && (
          <>
            <PlanFields initial={{}} submitLabel="Build my plan" onDone={onDone} />
            <button type="button" className="btn mt-2 w-full text-soft" onClick={onDone}>Skip for now</button>
          </>
        )}
      </div>
    </main>
  )
}
