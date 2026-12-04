# Phase 3 — sales execution
- AI preparation briefs for recorded scheduled customer meetings: questions, supported demo plan, risks, next step. No external actions.
- Local CRM overlap check at meeting creation, manual calendar export (UTC iCalendar, no attendees or invitations). No external free/busy or atomic concurrent booking guarantee.
- Proposal generation checks ownership of referenced offerings, meetings and outcomes; rejects inactive customers and mismatched records. AI-generated price is not the committed amount. An authorized human enters actual pricing.
- UI/hook requires evidence for recording sent or accepted and limits editing to drafts. Conditional update protects status races. These are client-side workflow safeguards, not DB-enforced rules; database triggers/RLS and commercial transition enforcement still need staging audit. Acceptance is not payment.
- No payment integrations, no automatic negotiation, no actual calendar sync, no sending, no deployments. Existing AI quota may be consumed only when invoked. CI and staging verification required.
