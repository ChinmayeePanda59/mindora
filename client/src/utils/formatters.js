export const CONCERN_CATEGORY_OPTIONS = [
  { value: 'academic_stress', label: 'Academic Stress' },
  { value: 'anxiety_overwhelm', label: 'Anxiety & Overwhelm' },
  { value: 'burnout_fatigue', label: 'Burnout & Fatigue' },
  { value: 'interpersonal', label: 'Interpersonal / Social' },
  { value: 'personal_adjustment', label: 'Personal Adjustment' },
  { value: 'general', label: 'General Wellbeing' },
];

export const CHECKIN_CATEGORY_OPTIONS = [
  { value: 'none', label: 'No specific concern' },
  ...CONCERN_CATEGORY_OPTIONS,
];

export const URGENCY_OPTIONS = [
  { value: 'low', label: 'Low — Whenever available' },
  { value: 'moderate', label: 'Moderate — Within 1–2 days' },
  { value: 'high', label: 'High — Needs prompt attention' },
  { value: 'critical', label: 'Critical — Urgent support' },
];

export const FOLLOW_UP_OUTCOME_OPTIONS = [
  { value: 'check_in_logged', label: 'Check-in Logged' },
  { value: 'plan_updated', label: 'Action Plan Updated' },
  { value: 'appointment_recommended', label: 'Appointment Recommended' },
  { value: 'escalated_to_counsellor', label: 'Escalate to Counsellor' },
  { value: 'resolved', label: 'Mark Case Resolved' },
];

export const CASE_STATUS_META = {
  open: { label: 'Open', tone: 'amber' },
  in_review: { label: 'In Review', tone: 'blue' },
  follow_up_scheduled: { label: 'Follow-Up Scheduled', tone: 'lavender' },
  escalated: { label: 'Escalated', tone: 'rose' },
  resolved: { label: 'Resolved', tone: 'emerald' },
};

export const URGENCY_META = {
  low: { label: 'Low', tone: 'slate' },
  moderate: { label: 'Moderate', tone: 'blue' },
  high: { label: 'High', tone: 'amber' },
  critical: { label: 'Critical', tone: 'rose' },
};

export const APPOINTMENT_STATUS_META = {
  requested: { label: 'Requested', tone: 'amber' },
  scheduled: { label: 'Scheduled', tone: 'blue' },
  confirmed: { label: 'Confirmed', tone: 'lavender' },
  rescheduled: { label: 'Rescheduled', tone: 'blue' },
  completed: { label: 'Completed', tone: 'emerald' },
  cancelled: { label: 'Cancelled', tone: 'slate' },
};

export function formatCategory(value) {
  if (!value || value === 'none') return 'None';
  return String(value)
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
