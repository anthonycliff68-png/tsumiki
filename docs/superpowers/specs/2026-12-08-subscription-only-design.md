# Subscription-only for new accounts (step 1 of 2)

## Why
Anthony believes Tsumiki is good enough that people will pay once they have felt it, and Free lets them stop before that point. Step 1 takes away the way out to Free for new people. Step 2, a separate project, adds the onboarding that sells the trial: brain dump → day, a week overview, and rhythm.

## Goals
- A new account can't use the app without an active subscription. Apple's existing 3-day introductory offer is the trial.
- Everyone who has Free today keeps it, permanently.
- It ships in the next App Store build, so new downloads get it on their very first launch.

## Non-goals
- New onboarding screens, the week overview, rhythm (step 2).
- Changing prices, plans or the trial length (stays 3 days).
- Removing the Free limits (5 habits / 5 to-dos). Existing Free users still need them.

## Anti-goals
- Someone on Free opens an update and finds a paywall they can't get past.
- A paywall with no route to Restore purchases or Delete account. Apple requires both.

## Approaches
- **A. Bring back the full-screen lock (chosen).** Restore `PaywallGate` from before `d4c5832` around the tabs. Accounts created after a new cutoff who aren't Pro get the paywall with no dismiss. Small, and it already passed App Review once.
- B. Keep Free in the code, but have the first-run `/plans` screen lose its exit. Rejected: the user lands back on Free after the first launch or after a reinstall, and every limit prompt would still offer "Continue to Free".
- C. Server-side lock in Supabase policies. Rejected: much bigger, and the client would still need its own screen.

## Design
- `entitlement.ts`: add `FREE_BEFORE`, an ISO timestamp. In `decideAccess`, a `'locked'` account created before it becomes a new state `'free'`. After it, the account stays `'locked'`.
  - `hasAccess` stays false for `'free'` (Free is not Pro), so `useIsPro` and every Free limit keep working unchanged.
  - A new `canEnter(access)` returns true for everything except `'locked'`.
  - Unit tests cover both sides of the cutoff.
- `PaywallGate` (restored) wraps the tabs and uses `canEnter`. It shows `Paywall` with Subscribe, Restore and Delete account, and no ✕ and no "Continue to Tsumiki Free".
- `/plans` and `FirstRunPlans`: unchanged for Free and Pro users. A gated user never reaches them, because the gate sits in front.
- Streak job (`supabase/functions/_shared/access.ts`): no change. A gated account already counts as locked, and Free accounts can't be in crews.
- **Cutoff value:** the minute the new build is downloadable on the App Store. It's set at submission to the expected release time. If review slips, move it forward with an over-the-air update, and never move it back (the same rule as `GRANDFATHERED_BEFORE`). Guessing late only gives a few extra people Free.
- **Copy:** update the App Store description's "Tsumiki is free to use…" paragraph in `docs/app-store-listing.md` and in App Store Connect with the same release.

## Left to the builder
- Wording of the gate's headline (reuse the existing `overTitle` copy if it fits).
- Leave the untracked spike files out of the release build.
