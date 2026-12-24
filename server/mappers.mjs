/**
 * Bidirectional mappers between the normalized PostgreSQL schema
 * (`0001_foundation/migration.sql`) and the frontend JSON contract (`src/model.ts`).
 */

const ROLE_TO_UI = { ADMIN: "Admin", EMPLOYEE: "Employee" };
const ROLE_TO_DB = { Admin: "ADMIN", Employee: "EMPLOYEE" };

const STAGE_TO_UI = {
  NEW: "New",
  CONTACTED: "Contacted",
  INTERESTED: "Interested",
  SITE_VISIT: "Site Visit",
  NEGOTIATION: "Negotiation",
  CONVERTED: "Converted",
  LOST: "Lost",
  NOT_INTERESTED: "Not Interested",
};
const STAGE_TO_DB = Object.fromEntries(
  Object.entries(STAGE_TO_UI).map(([k, v]) => [v, k]),
);

const TYPE_TO_UI = {
  APARTMENT: "Apartment",
  VILLA: "Villa",
  PLOT: "Plot",
  OFFICE: "Office",
};
const TYPE_TO_DB = Object.fromEntries(
  Object.entries(TYPE_TO_UI).map(([k, v]) => [v, k]),
);

const POSSESSION_TO_UI = {
  READY: "Ready",
  UNDER_CONSTRUCTION: "Under construction",
};
const POSSESSION_TO_DB = {
  Ready: "READY",
  "Under construction": "UNDER_CONSTRUCTION",
};

const INTENT_TO_UI = { BUY: "Buy", RENT: "Rent" };

const AVAIL_TO_UI = {
  AVAILABLE: "Available",
  RESERVED: "Reserved",
  SOLD: "Sold",
  ARCHIVED: "Archived",
};
const AVAIL_TO_DB = Object.fromEntries(
  Object.entries(AVAIL_TO_UI).map(([k, v]) => [v, k]),
);

const VISIT_STATUS_TO_UI = {
  SCHEDULED: "Scheduled",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  RESCHEDULED: "Rescheduled",
};
const VISIT_STATUS_TO_DB = Object.fromEntries(
  Object.entries(VISIT_STATUS_TO_UI).map(([k, v]) => [v, k]),
);

const FOLLOWUP_STATUS_TO_UI = {
  OPEN: "Open",
  COMPLETED: "Completed",
  MISSED: "Missed",
  CANCELLED: "Cancelled",
};
const FOLLOWUP_STATUS_TO_DB = Object.fromEntries(
  Object.entries(FOLLOWUP_STATUS_TO_UI).map(([k, v]) => [v, k]),
);

const CAMPAIGN_STATUS_TO_UI = {
  DRAFT: "Draft",
  PENDING_APPROVAL: "Pending approval",
  APPROVED: "Approved",
  SCHEDULED: "Scheduled",
  RUNNING: "Running",
  PAUSED: "Paused",
  COMPLETED: "Simulated delivery",
  CANCELLED: "Cancelled",
  FAILED: "Failed",
};
const CAMPAIGN_STATUS_TO_DB = {
  Draft: "DRAFT",
  "Pending approval": "PENDING_APPROVAL",
  Approved: "APPROVED",
  Scheduled: "SCHEDULED",
  Running: "RUNNING",
  Paused: "PAUSED",
  "Simulated delivery": "COMPLETED",
  Cancelled: "CANCELLED",
  Failed: "FAILED",
};

const CATEGORY_TO_UI = { MARKETING: "Marketing", UTILITY: "Utility" };
const CATEGORY_TO_DB = { Marketing: "MARKETING", Utility: "UTILITY" };

const DIRECTION_TO_UI = { INBOUND: "Inbound", OUTBOUND: "Outbound" };

export const toDbRole = (v) => ROLE_TO_DB[v] || (v === "ADMIN" ? "ADMIN" : "EMPLOYEE");
export const toUiRole = (v) => ROLE_TO_UI[v] || "Employee";

export const toDbStage = (v) => STAGE_TO_DB[v] || "NEW";
export const toUiStage = (v) => STAGE_TO_UI[v] || "New";

export const toDbType = (v) => {
  if (!v) return "APARTMENT";
  return TYPE_TO_DB[v] || (TYPE_TO_UI[String(v).toUpperCase()] ? String(v).toUpperCase() : "APARTMENT");
};
export const toUiType = (v) => TYPE_TO_UI[v] || "Apartment";

export const toDbPossession = (v) =>
  POSSESSION_TO_DB[v] || (v === "UNDER_CONSTRUCTION" ? "UNDER_CONSTRUCTION" : "READY");
export const toUiPossession = (v) => POSSESSION_TO_UI[v] || "Ready";

export const toDbIntent = (v) => (String(v).toLowerCase() === "rent" ? "RENT" : "BUY");
export const toUiIntent = (v) => INTENT_TO_UI[v] || "Buy";

export const toDbAvailability = (v) => AVAIL_TO_DB[v] || "AVAILABLE";
export const toUiAvailability = (v) => AVAIL_TO_UI[v] || "Available";

export const toDbVisitStatus = (v) => VISIT_STATUS_TO_DB[v] || "SCHEDULED";
export const toUiVisitStatus = (v) => VISIT_STATUS_TO_UI[v] || "Scheduled";

export const toDbFollowUpStatus = (v) => FOLLOWUP_STATUS_TO_DB[v] || "OPEN";
export const toUiFollowUpStatus = (v) => FOLLOWUP_STATUS_TO_UI[v] || "Open";

export const toDbCampaignStatus = (v) => CAMPAIGN_STATUS_TO_DB[v] || "DRAFT";
export const toUiCampaignStatus = (v) => CAMPAIGN_STATUS_TO_UI[v] || "Draft";

export const toDbCategory = (v) => CATEGORY_TO_DB[v] || "MARKETING";
export const toUiCategory = (v) => CATEGORY_TO_UI[v] || "Marketing";

export function toDbPriority(v) {
  if (v === "Hot" || v === "HOT") return { priority: "HOT", priority_score: 90 };
  if (v === "High") return { priority: "WARM", priority_score: 60 };
  return { priority: "WARM", priority_score: 20 };
}

export function toUiPriority(priority, score = 0) {
  if (priority === "HOT") return "Hot";
  if (priority === "WARM" && Number(score) >= 50) return "High";
  return "Normal";
}

export function parseCsvList(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  return String(v || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

export function toUiUser(row) {
  return {
    id: row.id,
    company: row.company_id,
    name: row.name,
    email: row.email,
    role: toUiRole(row.role),
    active: row.active !== false,
  };
}

export function toUiStaff(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: toUiRole(row.role),
    active: row.active !== false,
  };
}

export function toUiSettings(company) {
  return {
    name: company.name,
    logo: company.logo_url || "",
    contact: company.contact_email || "",
    address: company.address || "",
    sources: Array.isArray(company.lead_sources)
      ? company.lead_sources.join(",")
      : "Website,Referral,Walk-in,WhatsApp,Employee,Other",
    timezone: company.timezone || "Asia/Kolkata",
    currency: company.currency || "INR",
    cap: Number(company.daily_campaign_cap || 500),
    warning: Number(company.daily_warning_threshold || 450),
    sla: Number(company.first_response_sla_min || 60),
    weights: Array.isArray(company.matching_weights)
      ? company.matching_weights.map(Number)
      : [30, 25, 15, 10, 10, 10],
    employeeDrafts: company.employee_drafts_enabled !== false,
    reminders: company.reminders_enabled !== false,
    connected: Boolean(company.whatsapp_connected),
    lastSync: company.whatsapp_last_sync
      ? new Date(company.whatsapp_last_sync).toISOString()
      : "",
    ai: company.ai_enabled !== false,
    greeting: company.ai_greeting || "Hello! Which location are you considering?",
    collect: company.ai_collect_prefs || "",
    escalation: company.ai_escalation_prefs || "",
  };
}

export function toUiCustomer(row) {
  return {
    id: row.id,
    owner: row.owner_id || null,
    phone: row.phone,
    name: row.full_name,
    email: row.email || "",
    location: row.preferred_location || "",
    budget: Number(row.budget || 0),
    bhk: row.bhk == null ? 0 : Number(row.bhk),
    type: toUiType(row.property_type),
    possession: toUiPossession(row.possession_pref),
    intent: toUiIntent(row.intent),
    amenities: Array.isArray(row.amenities) ? row.amenities.join(", ") : "",
    priority: toUiPriority(row.priority, row.priority_score),
    source: row.lead_source || "Other",
    stage: toUiStage(row.stage),
    lossReason: row.loss_reason || "",
    consent: row.consent_status === "OPTED_IN",
    human: Boolean(row.human_handling),
    created: row.created_at
      ? new Date(row.created_at).toISOString()
      : new Date().toISOString(),
  };
}

export function toUiProperty(row, media = []) {
  return {
    id: row.id,
    customer: null,
    author: row.created_by_id || null,
    created: row.created_at ? new Date(row.created_at).toISOString() : "",
    kind: "Property",
    code: row.code,
    name: row.name,
    location: row.location,
    price: Number(row.price || 0),
    bhk: Number(row.bhk || 0),
    type: toUiType(row.property_type),
    intent: toUiIntent(row.intent),
    possession: toUiPossession(row.possession),
    availability: toUiAvailability(row.availability),
    amenities: Array.isArray(row.amenities) ? row.amenities.join(", ") : "",
    description: row.description || "",
    media: media.map((m) => ({
      id: m.id,
      kind: m.kind,
      title: m.title || "",
      url: m.url,
      mimeType: m.mime_type,
    })),
  };
}

export function toUiFollowUp(row) {
  return {
    id: row.id,
    customer: row.customer_id,
    author: row.assigned_to_id || row.created_by_id || null,
    created: row.created_at ? new Date(row.created_at).toISOString() : "",
    kind: "Follow-up",
    name: row.title,
    notes: row.notes || "",
    due: row.due_at ? new Date(row.due_at).toISOString() : "",
    status: toUiFollowUpStatus(row.status),
  };
}

export function toUiVisit(row) {
  return {
    id: row.id,
    customer: row.customer_id,
    author: row.assigned_to_id || row.created_by_id || null,
    created: row.created_at ? new Date(row.created_at).toISOString() : "",
    kind: "Visit",
    name: row.notes || "Property walkthrough",
    property: row.property_id,
    due: row.scheduled_at ? new Date(row.scheduled_at).toISOString() : "",
    status: toUiVisitStatus(row.status),
    feedback: row.feedback || "",
  };
}

export function toUiMessage(row) {
  return {
    id: row.id,
    customer: row.customer_id,
    author: row.author_id || null,
    created: row.created_at ? new Date(row.created_at).toISOString() : "",
    kind: "Message",
    name: row.body,
    direction: DIRECTION_TO_UI[row.direction] || "Outbound",
    ...(row.attachment ? { attachment: row.attachment } : {}),
  };
}

export function toUiActivity(row) {
  let kind = "Note";
  if (row.type === "CALL") kind = "Call";
  else if (row.type === "AI_PREVIEW") kind = "AI preview";
  else if (row.type === "STAGE_CHANGE" || row.type === "CONSENT_CHANGE" || row.type === "SYSTEM")
    kind = "Activity";

  const details = row.details && typeof row.details === "object" ? row.details : {};
  return {
    id: row.id,
    customer: row.customer_id,
    author: row.author_id || null,
    created: row.created_at ? new Date(row.created_at).toISOString() : "",
    kind,
    name: row.summary,
    ...details,
  };
}

export function toUiTemplate(row) {
  return {
    id: row.id,
    customer: null,
    author: row.created_by_id || null,
    created: row.created_at ? new Date(row.created_at).toISOString() : "",
    kind: "Template",
    name: row.name,
    category: toUiCategory(row.category),
    language: row.language || "English",
    header: row.header || "",
    body: row.body,
    footer: row.footer || "",
    status: row.status || "Demo approved",
  };
}

export function toUiCampaign(row, recipients = []) {
  const filters =
    row.audience_filters && typeof row.audience_filters === "object"
      ? row.audience_filters
      : {};
  return {
    id: row.id,
    customer: null,
    author: row.created_by_id || null,
    created: row.created_at ? new Date(row.created_at).toISOString() : "",
    kind: "Campaign",
    name: row.name,
    status: toUiCampaignStatus(row.status),
    location: row.location_filter || "",
    template: row.template_id || "",
    property: row.property_id || "",
    media: row.media_url || "",
    scheduledAt: row.scheduled_at ? new Date(row.scheduled_at).toISOString() : "",
    scheduled: row.scheduled_at ? new Date(row.scheduled_at).toISOString() : "",
    day: row.completed_at
      ? new Date(row.completed_at).toLocaleDateString("en-CA", {
          timeZone: "Asia/Kolkata",
        })
      : "",
    eligibleCount: Number(row.eligible_count || 0),
    excludedCount: Number(row.excluded_count || 0),
    excluded: Number(row.excluded_count || 0),
    sentCount: Number(row.sent_count || 0),
    deliveredCount: Number(row.delivered_count || 0),
    delivered: Number(row.delivered_count || 0),
    readCount: Number(row.read_count || 0),
    failedCount: Number(row.failed_count || 0),
    repliedCount: Number(row.replied_count || 0),
    recipients,
    ...filters,
  };
}

export function toUiImport(row) {
  return {
    id: row.id,
    customer: null,
    author: row.uploaded_by_id || null,
    created: row.created_at ? new Date(row.created_at).toISOString() : "",
    kind: "Import",
    name: row.file_name,
    total: Number(row.total_rows || 0),
    inserted: Number(row.inserted_count || 0),
    duplicates: Number(row.duplicate_count || 0),
    failed: Number(row.failed_count || 0),
    status: row.status,
  };
}

export function toUiAudit(row) {
  const details = row.details && typeof row.details === "object" ? row.details : {};
  return {
    id: row.id,
    customer: null,
    author: row.actor_id || null,
    created: row.created_at ? new Date(row.created_at).toISOString() : "",
    kind: "Audit",
    name: row.action,
    entityType: row.entity_type || "",
    entityId: row.entity_id || "",
    ...details,
  };
}
