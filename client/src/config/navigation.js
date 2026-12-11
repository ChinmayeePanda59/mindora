import {
  LayoutDashboard,
  HeartPulse,
  TrendingUp,
  ListChecks,
  LifeBuoy,
  CalendarClock,
  FolderKanban,
  ShieldCheck,
  BarChart3,
  Lock,
} from 'lucide-react';

export const ROLE_META = {
  student: {
    label: 'Student',
    workspaceTitle: 'Student Wellbeing Space',
    badgeTone: 'lavender',
    homePath: '/student',
  },
  mentor: {
    label: 'Faculty Mentor',
    workspaceTitle: 'Faculty Mentor Support Desk',
    badgeTone: 'blue',
    homePath: '/mentor',
  },
  counsellor: {
    label: 'Counsellor',
    workspaceTitle: 'Campus Counselling Workspace',
    badgeTone: 'emerald',
    homePath: '/counsellor',
  },
  admin: {
    label: 'College Admin',
    workspaceTitle: 'Institutional Wellbeing Analytics',
    badgeTone: 'slate',
    homePath: '/admin',
  },
};

export const ROLE_NAV_ITEMS = {
  student: [
    { to: '/student', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/student/checkin', label: 'Daily Check-In', icon: HeartPulse },
    { to: '/student/trends', label: 'Wellbeing Trends', icon: TrendingUp },
    { to: '/student/action-plans', label: 'Action Plans', icon: ListChecks },
    { to: '/student/support', label: 'Support Requests', icon: LifeBuoy },
    { to: '/student/appointments', label: 'Appointments', icon: CalendarClock },
  ],
  mentor: [
    { to: '/mentor', label: 'Mentor Overview', icon: LayoutDashboard, end: true },
    { to: '/mentor/cases', label: 'Assigned Cases', icon: FolderKanban },
    { to: '/mentor/appointments', label: 'Appointments', icon: CalendarClock },
  ],
  counsellor: [
    { to: '/counsellor', label: 'Counsellor Overview', icon: LayoutDashboard, end: true },
    { to: '/counsellor/cases', label: 'Support Cases', icon: FolderKanban },
    { to: '/counsellor/appointments', label: 'Appointments', icon: CalendarClock },
  ],
  admin: [
    { to: '/admin', label: 'Executive Summary', icon: LayoutDashboard, end: true },
    { to: '/admin/analytics', label: 'Campus Analytics', icon: BarChart3 },
    { to: '/admin/privacy', label: 'Privacy & Governance', icon: Lock },
  ],
};

export const BRAND_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Privacy-first by design',
    description: 'Private student check-in notes stay personal unless you explicitly consent to share.',
  },
  {
    icon: LifeBuoy,
    title: 'Support that stays with you',
    description: 'Every request is tracked with real timestamps, follow-ups, and 48-hour escalation.',
  },
];
