# Frost empty states: animated illustrated hero (short design)

Dec 17, part of Task 5 of the Frost ship plan. Small change.

## Why
Anthony wants the empty tabs to look flashy and engaging, a little animated, so a new user's first look at each tab invites them in instead of looking blank.

## Approaches
- A. Illustrated hero: a drawing in the tab's dock colour, a headline, one line, one button. **Picked by Anthony**, plus a little animation.
- B. Ghost preview: faded sample rows with a shimmer. Teaches more, less flashy.
- C. Big type on the photo, no card. Loudest, least on-brand with the white cards.

## Design
- One `Empty` card (already in `src/frost/ui.tsx`) grows a `kind` prop: `day | goals | projects | habits | rhythm | notes`. Each kind draws its own SVG hero in its dock colour: day blue, plans orange, rhythm green, notes purple.
- Motion, looping slowly (3 to 6 s), built with RN `Animated` (native driver, transforms and opacity only) on layered `react-native-svg` pieces. No new dependencies; OTA-safe.
  - My Day: sun bobs up a little, rays pulse.
  - Plans: flag waves on the peak.
  - Rhythm: ring ripples outward, a dot runs along the pulse line.
  - Notes: top page floats and tilts.
  - Button: a soft glow ring breathes behind the pill (borrowed from C).
- The card springs in on first show (existing Stagger).
- Reduce Motion on: everything stays still.
- Copy (headline / line / button):
  - My Day today: Plan your first day / One to-do is enough to start. / + Add a to-do
  - My Day future: Plan this day / Add something for later. / + Add a to-do
  - My Day past: Nothing was planned this day. (no line, no button, hero still)
  - Goals: Set your first goal / A habit you keep or a number you move. / + New goal
  - Projects: Start your first project / To-dos and a date to finish by. / + New project
  - Habits: Add a habit of its own / One that isn't part of a goal. / + New habit
  - Rhythm: Find your rhythm / Add a goal or habit to see how it's going. / Go to Plans
  - Notes: Clear your head / Write a note, or dump it all above. / + Write a note

## Non-goals
No Lottie or new libraries, no haptics (expo-haptics isn't installed), no change to what the buttons do.

## Left to the builder
Exact drawing shapes, sizes and timings, as long as it reads calm, not busy.
