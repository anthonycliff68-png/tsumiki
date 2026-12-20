# Onboarding: explain it, then do it (Dec 20, 2026)

Status: approved by Anthony, Dec 20
`~/Tsumiki App/design-direction-dec19/onboarding-prototype/index.html`.

## Why
New people sit through five slides, then sign in, before they make anything. This teaches each idea by having them do it
once, on their own goal or project, so they reach the paywall with a real plan.

## Goals
- Each screen says one thing, and the person does it on that same screen.
- They meet habits (repeat), to-dos (once, with smaller parts), days and times, ticking off, and the brain dump.
- The plan they build is the plan they get in the app.
- We can see which screen people leave on.

Not in this: any change to the paywall, the trial, or the app behind it.
It fails if it feels like a form, or if example items end up in someone's real plan.

## Flow
1. Welcome. "I have an account" goes straight to sign-in.
2. Pick a goal or project, or type your own. Block burst, and the sky takes its colour.
3. What gets you there: habits and to-dos fly into the plan. A to-do breaks into smaller parts.
4. When will you do it: habits on several days, to-dos on one, time chips plus Other.
5. Tick it off: practice on their own day. Ticks are cleared after and never saved.
6. Empty your head: brain dump, can be skipped.
7. Your day is ready, with Coming up, then sign-in.
8. Paywall, unchanged.

## Approaches
- **A. Build first, sign in at the end (picked; it is what the prototype shows).** The plan is kept on the phone until
  sign-in. Cost: the plan has to survive sign-in and the app closing.
- B. Sign in second, as now, then the new screens. Less work, but it keeps the account ask before any value.
- C. Only restyle the five slides. Smallest, but people still watch instead of do.

## How it is built
- Change `Onboard` in `src/frost/ui.tsx`; no second flow. The five slides go. Reuse `OB_GOALS`, `obOwn`, `ObStepEdit`,
  `ObBurst`, `Box`, `Strike`, `Sweep`, `obSort`, `ObUnfold`. RN Animated only, no new packages.
- `welcome.tsx` runs screens 1 to 7. The draft plan is saved with AsyncStorage after every change. `onboard.tsx` reads it
  after sign-in and opens at the paywall; with no draft it starts at screen 2. The draft is deleted once the plan saves.
- Leaving at the paywall keeps the draft, so coming back shows the same plan.
- An account that already has a plan never gets the draft added to it.
- **Gap found:** `planToWrites` drops a to-do's smaller parts today. Add them, with a test.
- Every preset has at least one thing on today, so My Day is never empty on day one.
- Reduce Motion: no flying or bursts, things just appear.

## Step tracking
Nothing records onboarding steps today. Plan: a small Supabase table that takes a random id, the screen name and the time,
with no name, email or plan text, and that the app can add to but not read. Check the App Store privacy answers before release.

## Shipping
A fresh install runs the version inside the App Store build on first launch, so an over-the-air update would miss the very
people this is for. It needs a new build. Anthony OKs the build and the release separately.

## Checks
Types and tests; a full run on the simulator for a goal, a project and a typed one; skip and back; close the app midway;
leave at the paywall and return; sign in with an account that already has a plan; a small phone; Reduce Motion.
