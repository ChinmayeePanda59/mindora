import { env } from '../config/env.js';

export function getCampusResources() {
  return [
    {
      id: 'campus_counselling',
      name: 'Campus Counselling & Wellbeing Center',
      category: 'emotional_support',
      audience: 'All students',
      description:
        'Confidential 1-on-1 counselling appointments, stress-management sessions, and walk-in support during campus hours.',
      accessMethod: `Book through MINDORA Support Request (Counsellor path) or visit ${env.campusCounsellingLocation}`,
      availability: env.campusCounsellingHours,
    },
    {
      id: 'faculty_mentoring',
      name: 'Faculty Mentoring & Academic Advising',
      category: 'academic_stress',
      audience: 'Undergraduate & postgraduate students',
      description:
        'Guidance on coursework pacing, assignment extensions, exam preparation, and balancing academic workload.',
      accessMethod: 'Request Faculty Mentor support in MINDORA',
      availability: 'By scheduled mentor slot',
    },
    {
      id: 'peer_wellbeing',
      name: 'Student Wellbeing Peer Circle',
      category: 'personal_adjustment',
      audience: 'All students',
      description:
        'Facilitated weekly peer support groups focusing on transition to campus life, study habits, and mindfulness.',
      accessMethod: 'Campus Student Union Wellness Portal',
      availability: 'Wednesdays & Fridays, 4:00 PM',
    },
    {
      id: 'campus_247_helpline',
      name: env.campusHelplineName,
      category: 'crisis_urgent',
      audience: 'Urgent / after-hours support',
      description:
        'Immediate human assistance outside standard office hours. If you are in immediate danger, contact local emergency services or campus security right away.',
      accessMethod: `Use "I Need Help Now" in MINDORA or contact ${env.campusHelplineContact}`,
      availability: '24/7',
    },
  ];
}

export const CAMPUS_RESOURCES = getCampusResources();
