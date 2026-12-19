# Phase 1 screen review

All 25 routes are implemented. The browser suite signs in and captures each screen at 1440×900, 820×1180 and 390×844. It checks document width and uncaught page errors. The results below distinguish shipped interactions from remaining acceptance work.

| # | Screen | Implemented coverage | Remaining or unverified |
|---|---|---|---|
| 01 | Sign-in | Email/password, visibility control, loading/error feedback, role-based session | Rate-limit threshold and expiry timeout were not exercised in the browser. |
| 02 | Administrator overview | CRM totals, selectable trend period, attention counts, recent leads, sources, employee performance, export and lead creation | Comparative prior-period trends and direct filtered drill-downs need refinement. |
| 03 | Employee workspace | Assigned records, personal pipeline metrics, upcoming work, profile actions and admin employee preview | Dedicated hot-lead and first-response summary tiles are absent. Employee scope was tested through the API. |
| 04 | WhatsApp connection | Simulated connection state, business identity, verification status, local sync timestamp and local template sync | Real verification, quality, tier and business-number linking require Meta. |
| 05 | Shared inbox | Searchable customer list, message history, replies, file attachment, template insertion, customer context and human takeover | Unread counts, service-window timers and external delivery receipts are outstanding. Attachment round-trip was not browser-tested. |
| 06 | Customer management | Creation, editing, archive, bulk archive, search, filters, sorting, pagination, columns, field-mapped import | CSV was tested end to end. XLSX and all column combinations still need browser checks. |
| 07 | Customer profile | Contact details, preferences, consent, ownership, timeline, notes, calls, follow-up, visit, matching and messaging | Every action is available from the profile. Automated UI coverage is partial. |
| 08 | Lead pipeline | Board and table, filters, draggable leads, keyboard-accessible edit action, persisted stages, required loss reason | Drag gestures on touch hardware were not tested. |
| 09 | Property inventory | Illustrated grid, table, filters, detail view, add/edit/archive, residential photo references | Property-specific brochure and photo upload management are outstanding. |
| 10 | Property matching | Both match directions, per-factor explanations, configurable weights, availability filtering | Unit checks cover complete, partial and missing preferences. Screen reader presentation awaits manual review. |
| 11 | AI replies | Enable/pause, greeting, saved preferences, record-based local preview, takeover check and preview history | Escalation automation and external AI are deferred. |
| 12 | Campaigns | Draft wizard, audience filters, consent exclusion, template preview, admin review, schedule, pause, cancel and simulated delivery with daily cap | Import is accessible from Customers. Scheduled delivery requires an explicit admin action when due. |
| 13 | Template manager | Searchable local templates, category, language, header, body, footer, variable preview in composer and campaign | Meta approval is simulated. Category filtering and richer media headers remain. |
| 14 | Follow-ups | Create, reschedule, complete, date-based buckets, employee/customer filters, reminders and update history | Time-boundary behavior outside the local business timezone needs verification. |
| 15 | Site visits | Agenda/week/month, booking, property selection, conflict checks, rescheduling, cancellation, completion feedback and follow-up creation | Conflict resolution and calendar navigation were not exhaustively UI-tested. |
| 16 | Employees | Create, edit, activate/deactivate, assigned counts, reassignment guard, ten-account limit | Creation and deactivation guard tested. Ten-user boundary awaits a dedicated test. |
| 17 | Lead sources | Date range, per-source counts, hot leads, conversion rate and underlying records | No historical breakdown of each source across successive periods. |
| 18 | Team performance | Sortable performance table, assignments, calls, responses, tasks, visits, negotiations, conversions and losses | Historical employee attribution after repeated reassignment requires further reconciliation. |
| 19 | Campaign analytics | Eligible/excluded counts, simulated delivered totals, campaign history and location breakdown | Read, fail and reply events, queued funnel and conversion attribution are outstanding. |
| 20 | Message usage | Local message counts, period selector, simulated deliveries, daily cap/warning and separated cost categories | Monetary estimates and detailed usage trends are outstanding. Actual billing is outside Phase 1. |
| 21 | Reactivation | Inactive/lost customer rules, consent, best available match and scoped campaign draft preparation | Newly listed inventory notifications and detailed inactivity explanations are outstanding. |
| 22 | Lead response monitoring | First employee call/reply timing, SLA comparison, pending indicators and reassignment | Automated tests do not cover every SLA boundary. |
| 23 | Lost leads | Date range, reason counts, location/employee distribution and customer list | More detailed employee-level loss trends are outstanding. |
| 24 | Company settings | Company identity, logo, contact, address, source list, in-app reminders, campaign thresholds and profile editing | INR and Asia/Kolkata are the supported defaults. Logo upload and every setting have not been browser-tested. |
| 25 | Automation and permissions | Manual assignment, employee scope enforcement, draft permission, SLA configuration and audit history | Round-robin preferences and background assignment are outstanding. |

## Issues corrected during the build

- The first inventory grid used repeated icons. Local illustrative photographs now distinguish the listings, and selecting a grid listing scrolls its details into view.
- The initial admin preview of the employee dashboard showed an empty personal queue. Administrators can choose an employee to inspect their actual workload.
- A narrow tablet sidebar consumed room needed by the data tables. The navigation drawer now activates through 900 px. Keyboard users can close it with Escape and return to the trigger.
- The initial test harness started a second Vite WebSocket listener and raised browser errors. The final suite runs the built application on an isolated server and database.
- Capture timing could show an empty image area while listing photos decoded. Visible photos finish decoding before screenshots are taken.
- The initial spreadsheet dependency and a Prisma tooling dependency raised package advisories. The importer now uses dedicated CSV and XLSX readers, and the lockfile resolves the patched Prisma dependency.

## Evidence and limits

Screenshot contact sheets are under qa/screenshots. The before sheet captures the first working implementation, as the starting repository was empty. The original dashboard reference was unavailable. Reported viewport checks use Chromium device dimensions. Physical touch behavior, Safari, Firefox, full assistive-technology testing, external PostgreSQL deployment and production operations remain unverified. Tests cover selected workflows and access rules rather than every possible combination of controls.

