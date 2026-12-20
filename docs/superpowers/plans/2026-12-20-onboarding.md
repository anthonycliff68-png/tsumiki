# New onboarding: build plan

Spec: `docs/superpowers/specs/2026-12-20-onboarding-design.md` (approved Dec 20). Look and copy: the approved prototype,
`~/Tsumiki App/design-direction-dec19/onboarding-prototype/index.html`. Built in one session, no TDD (Anthony's rule).

**Constraints:** paywall untouched. No new packages. Reduce Motion means no flying, bursts or loops. Nothing released,
committed or added to the live database without Anthony's OK.

- [x] 1. **Smaller parts get saved.** `planToWrites` returns `steps` (todo_steps rows with ids and the real to-do id, all undone);
      `savePlan` upserts them after `todos`. Test in `src/lib/onboardSave.test.ts`.
- [x] 2. **Draft.** `reviveDraft(raw, today)` in `onboardSave.ts` (pure, tested): bad JSON gives null, `by` becomes a Date again, to-dos
      dated before today move to today. `src/lib/onboardDraft.ts` wraps AsyncStorage: `loadDraft`, `saveDraft`, `clearDraft`.
- [x] 3. **Screens.** New file `src/frost/onboard.tsx` with `Onboard({ pages, draft, onDraft, onDone, onSignIn, paywall })`, pages
      `welcome, pick, steps, when, tick, dump, ready, paywall`. The old `Onboard`, its slides and their demos leave `ui.tsx`.
      (Spec said to change it in ui.tsx. A separate file keeps the two bug fixes committable on their own; there is still one flow.)
- [x] 4. **Routes.** `welcome.tsx` runs welcome to ready and saves the draft; `onboard.tsx` loads it and opens at the paywall, or at
      pick without one, and clears it once the plan saves. The tabs' Gate clears a leftover draft for accounts that already have a plan.
- [x] 5. **Check.** Types, tests, then the flow: goal, project, typed own, back, skip, close midway, small phone, Reduce Motion.
      On his phone through a temporary preview route that never saves or signs out.

Later, each needs Anthony's OK: step-tracking table, App Store privacy answers, App Store build, release.
