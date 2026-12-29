# Flexible weekly sessions (r13)

The visible session numbers 1–6 map to the immutable database slot identifiers
`[1,3,5,2,4,6]`. The first three slots and exercise IDs are never renumbered.
Legacy plans without `sessionCount` still mean three sessions; existing JSON is
not rewritten. New plans store `sessionCount` (integer 1–6) and six arrays;
inactive arrays must be empty. A reduction with exercises in removed slots is
rejected until the coach reorganizes the draft. Historical sessions remain
visible in reports and recovery irrespective of the current plan count.

The migration expands the two training_day checks, adds template frequency
metadata, and retains all existing authorization, version CAS and exercise
validation on routine publication. It makes no INSERT/UPDATE/DELETE against
existing routine, session or version rows.

Deployment sequence:
1. Apply the additive migration `20261229154814_gym_flexible_weekly_sessions.sql`.
2. Verify the training_day constraints, permission/role checks, and unchanged
   routine/session/version fingerprints.
3. Deploy the r13 frontend. Older clients with an explicit count cannot
   accidentally drop its metadata through the routine publishing RPC.
4. For a newly created athlete, the coach publishes an empty plan with the
   selected count through the existing authenticated RPC. If publication fails
   after account creation, the draft remains available for explicit retry.
