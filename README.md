# MINDORA — AI-Powered Campus Wellbeing & Early Support System

> **Tagline:** *Your voice matters. Your support shouldn't stop at asking.*

MINDORA is a full-stack, privacy-first campus wellbeing and early-support platform connecting student self-reflection, transparent rule-based early warnings, responsible Google Gemini AI guidance, confidential mentor/counsellor support workflows, and privacy-protected institutional analytics.

---

## 1. Problem Statement & Objectives

### Problem Statement
Campus mental health and student support systems often break down at three points: students hesitate to reach out early, requests submitted through generic forms lack follow-up accountability, and institutions lack aggregate visibility without compromising individual student privacy.

### Objectives
1. Give students a calm, private space for daily wellbeing check-ins, personal mood/stress trends, and actionable self-care plans.
2. Detect repeated rising stress patterns early using transparent, explainable baseline rules—never clinical labels or diagnoses.
3. Provide responsible, non-diagnostic Google Gemini AI support (action plans, academic stress pacing, weekly reflections, consented staff summaries, and campus resource matching) that fails gracefully if unavailable.
4. Ensure support requests stay accountable with load-balanced mentor/counsellor assignment, **I Need Help Now** urgent routing, follow-up tracking, student feedback, and an automatic **48-hour unanswered escalation scheduler**.
5. Deliver aggregated institutional analytics to College Admins with k-anonymity small-group suppression (`< 5` cases) and zero PII exposure.

---

## 2. Main Features by Role

- **Student (`/student`):** Registration & JWT login, Daily Wellbeing Check-In (mood, stress, sleep, energy, concern category, private reflection notes), Recharts Mood/Stress Trends, Transparent Early Warning Reflections, AI Weekly Wellbeing Reflection, Manual & Gemini-assisted Action Plans (General & Academic Stress modes), Campus Support Resource directory & AI matching, Support Requests with explicit consent toggles, **I Need Help Now** urgent escalation, Appointment requests/cancellation, and Follow-Up Feedback.
- **Faculty Mentor (`/mentor`):** Assigned caseload overview, pending case alerts, consented numeric check-in metrics (private journals excluded), consented AI concern summaries, case status updates, follow-up logging, appointment management, and one-click Mentor-to-Counsellor escalation.
- **Counsellor (`/counsellor`):** Assigned cases & intake queue, urgent/emergency prioritization, escalation history, counsellor-only confidential follow-up notes (hidden from students, mentors, and admins), appointment scheduling/confirmation/rescheduling/completion, 48-hour overdue escalation checks, and case resolution.
- **College Admin (`/admin`):** Total registered students, total/pending/in-progress/resolved cases, average first-response time (hours), follow-up completion rate, monthly support trends, concern category distribution with `< 5` small-group suppression, and governance sweep controls.

---

## 3. System Architecture & Technology Stack

- **Frontend:** React.js 18, Vite 7, Tailwind CSS 3 (lavender, crisp white, and soft-blue design system), React Router 7 (with `React.lazy` route code splitting), Axios (JWT & `401` expiry interceptor), Recharts 2, Lucide icons.
- **Backend:** Node.js 22 (ESM), Express.js 4, Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, `express-rate-limit`.
- **Database:** MongoDB (compatible with local MongoDB or MongoDB Atlas `mongodb+srv://`).
- **AI Integration:** `@google/genai` (`gemini-2.5-flash` with retry/fallback and strict non-diagnostic `systemInstruction`).

```text
Mindora/
├── client/
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── tests/
│   │   ├── phase4.test.mjs
│   │   ├── phase5.test.mjs
│   │   └── browser-e2e.mjs
│   └── src/
│       ├── api/            # Axios client & domain API modules
│       ├── components/     # Common UI, Layout, Charts, Support & Appointment panels
│       ├── config/         # Role metadata & sidebar navigation definitions
│       ├── context/        # AuthContext & NotificationContext
│       ├── pages/          # Auth pages & Student, Mentor, Counsellor, Admin dashboards
│       └── utils/          # Date, status, category formatters
└── server/
    ├── .env.example
    ├── tests/
    │   ├── phase2.test.js ... module7-admin-analytics.test.js
    │   ├── live-e2e.integration.mjs
    │   ├── live-gemini.integration.mjs
    │   └── cleanup-test-records.mjs
    └── src/
        ├── config/         # env.js & db.js
        ├── controllers/    # auth, checkin, actionPlan, case, followUp, appointment, admin
        ├── middleware/     # auth, role RBAC, dbReady, error handling
        ├── models/         # User, CheckIn, ActionPlan, SupportCase, FollowUp, Appointment
        ├── routes/         # Express REST routers
        ├── scripts/        # Dev-only fictional demo seed script (seedDev.js)
        ├── services/       # aiService, earlyWarningService, trendService, escalationService, assignmentService, analyticsService, campusResources
        ├── app.js
        └── server.js       # HTTP bootstrap + 48h escalation scheduler
```

---

## 4. Database Design & Indexes

- **`User`**: `name`, `email` (unique index), `passwordHash` (`select: false`), `role` (`student|mentor|counsellor|admin`), `department`, `yearOfStudy`, `specialization`, `isActive`, `lastLoginAt`.
- **`CheckIn`**: `studentId` (indexed), `moodScore` (1–10), `stressScore` (1–10), `concernCategory`, `sleepHours`, `energyLevel`, `tags`, `reflectionNote` (private), `checkInDate` (`YYYY-MM-DD`, compound index `{ studentId: 1, checkInDate: -1 }`).
- **`ActionPlan`**: `studentId` (indexed), `title`, `focusArea`, `guidanceNote`, `disclaimer`, `steps[]`, `aiGenerated`, `aiModel`, `sourceCheckInIds[]`, `status`.
- **`SupportCase`**: `caseCode` (unique), `studentId`, `assignedTo`, `assignedRole`, `requestedPath`, `category`, `urgency`, `isEmergency`, `title`, `description`, `shareRecentCheckIns`, `consentToAiSummary`, `consentRecordedAt`, `aiSummary`, `status`, `firstRespondedAt`, `resolvedAt`, `autoEscalated48h`, `escalationHistory[]`, `studentFeedback`; compound indexes `{ assignedTo: 1, status: 1, urgency: -1 }` and `{ status: 1, firstRespondedAt: 1, autoEscalated48h: 1, createdAt: 1 }`.
- **`FollowUp`**: `caseId` (indexed), `authorId`, `authorRole`, `note`, `confidentialNote` (restricted strictly to `counsellor` role), `nextFollowUpDate`, `outcome`.
- **`Appointment`**: `caseId`, `studentId`, `counsellorId`, `assignedStaffId`, `assignedStaffRole`, `purpose`, `scheduledAt`, `appointmentDate`, `appointmentTime`, `durationMins`, `mode`, `locationOrLink`, `status`, `notes`.

---

## 5. API Overview

- **Health & Auth:** `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- **Check-Ins & AI Reflections:** `POST /api/checkins`, `GET /api/checkins`, `GET /api/checkins/trends`, `GET /api/checkins/alerts`, `GET /api/checkins/weekly-reflection`
- **Action Plans & Campus Resources:** `GET /api/action-plans`, `POST /api/action-plans`, `POST /api/action-plans/generate`, `POST /api/action-plans/:id/steps`, `PATCH /api/action-plans/:id/steps/:stepId`, `GET /api/action-plans/resources`
- **Support Cases & Follow-Ups:** `POST /api/cases`, `GET /api/cases`, `GET /api/cases/:id`, `PATCH /api/cases/:id/status`, `GET /api/cases/:id/followups`, `POST /api/cases/:id/followups`, `POST /api/cases/:id/feedback`, `POST /api/cases/escalate-overdue`
- **Appointments:** `GET /api/appointments/staff-options`, `POST /api/appointments`, `GET /api/appointments`, `GET /api/appointments/:id`, `PATCH /api/appointments/:id`
- **Admin Analytics:** `GET /api/admin/analytics`

---

## 6. Gemini AI Integration & Safety

- Implemented in `server/src/services/aiService.js` using `@google/genai` (`GEMINI_API_KEY` stays strictly on the backend).
- **Features:** Personalized Action Plan generation (`general` and `academic_stress` modes), AI Weekly Wellbeing Reflection, AI Campus Resource Matching, and consent-gated Staff Concern Summaries.
- **Safety Boundaries:** System instructions forbid diagnosis, clinical classification, prescriptions, or emergency triage decisions; private `reflectionNote` text is excluded from AI payloads; urgent **"I Need Help Now"** routing operates deterministically without AI dependency; missing/invalid keys or transient errors return `503 AI_UNAVAILABLE` cleanly with zero fake responses.

---

## 7. Environment Configuration, Installation & Running Locally

### Configuration (`server/.env`)
Copy `server/.env.example` to `server/.env` and configure:
- `MONGO_URI` — Local MongoDB (`mongodb://127.0.0.1:27017/mindora`) or MongoDB Atlas (`mongodb+srv://<user>:<password>@<cluster>.mongodb.net/mindora?retryWrites=true&w=majority`)
- `JWT_SECRET` — Long random string
- `GEMINI_API_KEY` — Google Gemini API key from Google AI Studio
- `GEMINI_MODEL` — Defaults to `gemini-2.5-flash`
- Optional campus contacts: `CAMPUS_COUNSELLING_LOCATION`, `CAMPUS_COUNSELLING_HOURS`, `CAMPUS_HELPLINE_NAME`, `CAMPUS_HELPLINE_CONTACT`

### Installation & Local Start
```bash
# Terminal 1 — Backend API & 48h Escalation Scheduler
cd server
npm install
npm run dev

# Terminal 2 — Frontend Vite Dev Server
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

### Optional Dev-Only Fictional Seed Script
```bash
cd server
npm run seed:dev
```
Creates 4 clearly fictional non-production accounts (`student.demo@mindora.local`, `mentor.demo@mindora.local`, `counsellor.demo@mindora.local`, `admin.demo@mindora.local`) if absent. Automatically aborts when `NODE_ENV=production`.

---

## 8. Running Tests & Production Build

```bash
# Backend unit tests (40 tests)
cd server
npm test

# Live MongoDB E2E workflow integration test
npm run test:live

# Live Google Gemini API integration test (requires GEMINI_API_KEY)
npm run test:gemini

# Frontend unit tests & Vite production build
cd ../client
npm test
npm run build
```

---

## 9. Security, Privacy & Deployment Considerations

- **Password & Token Security:** `bcryptjs` (12 salt rounds), `passwordHash` excluded by default (`select: false`), JWT Bearer verification, auth rate limiting (`60 req / 15 min`), `helmet` security headers.
- **Data Isolation:** Students access only their own check-ins, plans, cases, and appointments. Mentors/counsellors access only authorized assigned/intake cases. Private `reflectionNote`s are never exposed to staff or admins. `confidentialNote` on follow-ups is restricted exclusively to `counsellor`.
- **Admin Privacy:** `/api/admin/analytics` aggregates counts only, applies k-anonymity small-group suppression (`< 5` plus complementary suppression), and never returns PII.
- **Production Deployment Checklist:**
  1. Set `NODE_ENV=production` and a strong `JWT_SECRET`.
  2. Set `ALLOW_OPEN_ROLE_REGISTRATION=false` (default in production) and configure `STAFF_INVITE_CODE` & `ADMIN_INVITE_CODE`.
  3. Set `MONGO_URI` to your MongoDB Atlas `mongodb+srv://` cluster URI with IP allowlisting/TLS enabled, and set `CLIENT_URL` to your deployed frontend origin.
  4. Build `client/` with `npm run build` (`client/dist/`) and serve via static hosting/reverse proxy, or behind your Node deployment.

---

## 10. Current Limitations
- Local verification ran against **local MongoDB (`127.0.0.1`)**; remote **MongoDB Atlas** deployment remains pending until an Atlas cluster URI is placed in `server/.env`.
- Browser E2E checks (`client/tests/browser-e2e.mjs`) target desktop viewport (`1366x850`) with Chrome; responsive Tailwind breakpoints (`sm`/`md`/`lg`) are implemented across layouts.
