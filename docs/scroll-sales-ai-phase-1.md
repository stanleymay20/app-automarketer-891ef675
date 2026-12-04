# Scroll Sales AI — phase 1
Review-first implementation in the existing First Client workspace. A user explicitly runs the existing three-step enrichment, qualification and value-estimation pipeline for one customer. The new review_only mode cannot route to automatic sending. The work queue uses real CRM records, not simulated agent activity. No extra dependencies or new database tables.

## Release blockers
- Existing autopilot-tick uses a service-role bearer while send-outreach authenticates a real user session. Do not repair by blindly accepting privileged callers or bypassing approval. Design a dedicated authorization and consent contract, suppression checks, idempotency and atomic quotas before enabling unattended sending.
- Meeting tracking is manual; calendar integration, reply drafting, negotiation and contract/payment execution are future work.
- Validate the new review routing against staging, verify tenant isolation, concurrent state changes, RLS, failed steps and review UI; run CI before merge.
- No email sends or production settings changes are part of this phase. Existing provider calls may consume existing AI quota when the user runs research.
