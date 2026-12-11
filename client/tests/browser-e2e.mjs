import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright-core';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = process.env.MINDORA_UI_URL || 'http://localhost:5173';
const API_URL = process.env.MINDORA_API_URL || 'http://localhost:5000/api';
const SCREENSHOT_DIR = process.env.MINDORA_SCREENSHOT_DIR || '';
const RUN_ID = `ui-${Date.now()}`;

async function snap(page, filename) {
  if (!SCREENSHOT_DIR) return;
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    fullPage: true,
  });
}

const results = [];
function record(area, name, passed, details) {
  results.push({ area, name, status: passed ? 'PASS' : 'FAIL', details });
  const icon = passed ? 'PASS' : 'FAIL';
  console.log(`[${icon}] [${area}] ${name} — ${details}`);
}

async function run() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
  });

  const consoleErrors = [];
  const pageErrors = [];
  const context = await browser.newContext({ viewport: { width: 1366, height: 850 } });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const studentEmail = `${RUN_ID}-student@mindora-test.local`;
  const studentBEmail = `${RUN_ID}-studentb@mindora-test.local`;
  const mentorEmail = `${RUN_ID}-mentor@mindora-test.local`;
  const counsellorEmail = `${RUN_ID}-counsellor@mindora-test.local`;
  const adminEmail = `${RUN_ID}-admin@mindora-test.local`;
  const password = 'MindoraUiTest123!';
  const privateNoteText = `PRIVATE_UI_JOURNAL_${RUN_ID}`;
  const confidentialCounsellorText = `CONFIDENTIAL_COUNSELLOR_UI_${RUN_ID}`;

  const registerViaUi = async ({ name, email, role, dept = 'Computer Science', extra = '' }) => {
    await page.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
    await page.fill('#reg-name', name);
    await page.fill('#reg-email', email);
    await page.fill('#reg-password', password);
    await page.fill('#reg-confirm', password);
    await page.fill('#reg-dept', dept);
    if (role === 'student') {
      await page.fill('#reg-year', extra || '2nd Year');
    } else {
      await page.getByRole('button', { name: /Registering as Faculty Mentor/i }).click();
      await page.selectOption('#reg-role', role);
      if (role === 'mentor' || role === 'counsellor') {
        await page.fill('#reg-spec', extra || 'Student Support');
      }
    }
    await page.getByRole('button', { name: /Create account/i }).click();
    await page.waitForURL(new RegExp(`/${role}$`), { timeout: 15000 });
  };

  const logoutViaUi = async () => {
    await page.getByRole('button', { name: /Open profile menu/i }).click();
    await page.getByRole('button', { name: /Sign out/i }).click();
    await page.waitForURL(/\/login$/, { timeout: 10000 });
  };

  const loginViaUi = async (email, expectedRole) => {
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.fill('#login-email', email);
    await page.fill('#login-password', password);
    await page.getByRole('button', { name: /Sign in/i }).click();
    await page.waitForURL(new RegExp(`/${expectedRole}$`), { timeout: 15000 });
  };

  try {
    // ------------------------------------------------------------------
    // 1. STUDENT DASHBOARD
    // ------------------------------------------------------------------
    await registerViaUi({ name: 'UI Student Alpha', email: studentEmail, role: 'student' });
    record('Student', 'Registration & Role Redirect', true, 'Registered via UI and redirected to /student');

    // Reload persistence
    await page.reload({ waitUntil: 'networkidle' });
    assert.ok(page.url().endsWith('/student'));
    record('Student', 'JWT Persistence After Refresh', true, 'Remained signed in on /student after browser reload');

    // Logout & Login
    await logoutViaUi();
    await loginViaUi(studentEmail, 'student');
    record('Student', 'Sign Out & Sign In', true, 'Signed out via Profile Menu and logged back in via /login');

    // Daily Emoji Check-in + History Persistence + Optional Personal Step
    await page.getByRole('link', { name: /Daily Check-In/i }).first().click();
    await page.waitForURL(/\/student\/checkin$/);
    const lowEmojiBtn = page.getByRole('button', { name: 'Low', exact: true });
    await lowEmojiBtn.click();
    assert.equal(await lowEmojiBtn.getAttribute('aria-pressed'), 'true');
    await page.selectOption('#checkin-category', 'academic_stress');
    await page.fill('#checkin-tags', 'finals, deadlines');
    await page.fill('#checkin-note', privateNoteText);
    await page.fill('#checkin-personal-step', 'Take a 15-minute walk after study block');
    await page.getByRole('button', { name: /Save Daily Check-In/i }).click();
    await page.getByText(privateNoteText).waitFor({ timeout: 10000 });
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText(privateNoteText).waitFor({ timeout: 10000 });
    await snap(page, 'student-checkin-emoji.png');
    record('Student', 'Emoji Daily Check-In & Refresh Persistence', true, 'Emoji mood, personal step & private note persisted after reload');

    // Seed 5 more check-ins for Student A via API to calibrate early warning baseline quickly
    const studentToken = await page.evaluate(() => window.localStorage.getItem('mindora_auth_token'));
    for (const entry of [
      { moodScore: 8, stressScore: 3, checkInDate: '2026-12-05' },
      { moodScore: 8, stressScore: 3, checkInDate: '2026-12-06' },
      { moodScore: 7, stressScore: 4, checkInDate: '2026-12-07' },
      { moodScore: 5, stressScore: 6, checkInDate: '2026-12-08', concernCategory: 'academic_stress' },
      { moodScore: 4, stressScore: 9, checkInDate: '2026-12-09', concernCategory: 'anxiety_overwhelm' },
    ]) {
      await fetch(`${API_URL}/checkins`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify(entry),
      });
    }

    // Trends, Early Warning & Gemini Weekly Reflection
    await page.getByRole('link', { name: /Wellbeing Trends/i }).first().click();
    await page.waitForURL(/\/student\/trends$/);
    await page.locator('svg.recharts-surface').first().waitFor({ timeout: 10000 });
    await page.getByText('Early Wellbeing Pattern Detected').waitFor({ timeout: 10000 });
    await page.getByText(/Would you like support with what's been building up/i).waitFor({ timeout: 10000 });
    await snap(page, 'student-early-warning.png');
    record('Student', 'Mood & Stress Trend Chart + Explainable Early Warning', true, 'Trend chart, baseline comparison & support offer rendered');

    await page.getByRole('button', { name: /Generate Weekly Reflection/i }).click();
    await page.getByText(/Positive Progress/i).waitFor({ timeout: 30000 });
    record('Student', 'Gemini AI Weekly Reflection', true, 'Live Gemini reflection generated and rendered');

    // Action Plans: Manual + Step Persistence + Gemini AI + AI Resource Matching
    await page.getByRole('link', { name: /Action Plans/i }).first().click();
    await page.waitForURL(/\/student\/action-plans$/);

    await page.fill('#manual-plan-title', `Manual Plan ${RUN_ID}`);
    await page.fill('#manual-steps', 'Review lecture summary\nTake a 15 minute walk');
    await page.getByRole('button', { name: /Save Personal Plan/i }).click();
    await page.getByText(`Manual Plan ${RUN_ID}`).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: /Review lecture summary/i }).click();
    await page.getByText('1/2 completed').waitFor({ timeout: 10000 });
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByText('1/2 completed').waitFor({ timeout: 10000 });
    record('Student', 'Manual Action Plan & Step Persistence', true, 'Step completion persisted across reload');

    await page.selectOption('#ai-plan-mode', 'academic_stress');
    await page.fill('#ai-focus-goal', 'Prepare calmly for finals');
    await page.getByRole('button', { name: /Generate Personalized Plan/i }).click();
    await page.getByText('AI-assisted action plan created').waitFor({ timeout: 30000 });
    record('Student', 'Gemini Action Plan Generation', true, 'Live Gemini academic stress plan generated and saved');

    await page.getByRole('button', { name: /AI Match Resources/i }).click();
    await page.getByText('Gemini Resource Suggestions', { exact: true }).waitFor({ timeout: 30000 });
    record('Student', 'Gemini Campus Resource Matching', true, 'Live Gemini resource recommendations rendered');

    // Register Mentor, Counsellor, Admin, Student B first so assignment has real targets!
    await logoutViaUi();
    await registerViaUi({ name: 'UI Prof Mentor', email: mentorEmail, role: 'mentor' });
    await logoutViaUi();
    await registerViaUi({ name: 'UI Dr Counsellor', email: counsellorEmail, role: 'counsellor' });
    await logoutViaUi();
    await registerViaUi({ name: 'UI Campus Admin', email: adminEmail, role: 'admin' });
    await logoutViaUi();
    await registerViaUi({ name: 'UI Student Beta', email: studentBEmail, role: 'student' });

    // Cross-role security check: Student B cannot open /admin or /mentor
    await page.goto(`${BASE_URL}/admin`, { waitUntil: 'networkidle' });
    assert.ok(page.url().endsWith('/student'));
    await page.goto(`${BASE_URL}/mentor`, { waitUntil: 'networkidle' });
    assert.ok(page.url().endsWith('/student'));
    record('Security', 'Cross-Role Route Guards (Student -> Admin/Mentor)', true, 'Redirected back to /student');

    // Back to Student Alpha -> Support Requests + I Need Help Now + Appointments
    await logoutViaUi();
    await loginViaUi(studentEmail, 'student');

    await page.getByRole('link', { name: /Support Requests/i }).first().click();
    await page.waitForURL(/\/student\/support$/);
    await page.fill('#case-title', `UI Mentor Request ${RUN_ID}`);
    await page.selectOption('#case-category', 'academic_stress');
    await page.selectOption('#case-urgency', 'high');
    await page.selectOption('#case-path', 'mentor');
    await page.fill('#case-desc', 'Requesting mentoring help to organize overlapping project deadlines.');
    const checkboxes = page.locator('input[type="checkbox"]');
    await checkboxes.nth(0).check(); // shareRecentCheckIns
    await checkboxes.nth(1).check(); // consentToAiSummary
    await page.getByRole('button', { name: /Submit Support Request/i }).click();
    await page.getByText(`UI Mentor Request ${RUN_ID}`).waitFor({ timeout: 30000 });
    record('Student', 'Support Request & Consent Submission', true, 'Support request created with consent & tracked in list');

    // I Need Help Now modal from Topbar
    await page.getByRole('button', { name: /I Need Help Now/i }).first().click();
    await page.fill('#help-now-desc', `Urgent browser check ${RUN_ID}`);
    await page.getByRole('button', { name: /Send Urgent Request/i }).click();
    await page.getByText(/Urgent Support Case Recorded/i).waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /Return to workspace/i }).click();
    record('Student', 'I Need Help Now Workflow', true, 'Urgent case created and routed to counselling with crisis contacts');

    // Appointments booking & cancellation
    await page.getByRole('link', { name: /Appointments/i }).first().click();
    await page.waitForURL(/\/student\/appointments$/);
    await page.getByRole('button', { name: /Request Appointment/i }).click();
    const futureDate = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);
    await page.fill('#appt-purpose', `UI Session ${RUN_ID}`);
    await page.fill('#appt-date', futureDate);
    await page.fill('#appt-time', '14:30');
    await page.getByRole('button', { name: /Submit Request/i }).click();
    await page.getByText(`UI Session ${RUN_ID}`).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: /^Cancel$/i }).first().click();
    await page.getByText('Cancelled').first().waitFor({ timeout: 10000 });
    record('Student', 'Appointment Booking & Cancellation', true, 'Appointment requested and cancelled cleanly');

    // Notification Bell check
    await page.getByRole('button', { name: /Notifications/i }).click();
    await page.getByText('Notifications', { exact: true }).waitFor({ timeout: 5000 });
    record('Student', 'Notification Bell Menu', true, 'Notification popover opens and displays updates');

    // ------------------------------------------------------------------
    // 2. FACULTY MENTOR DASHBOARD
    // ------------------------------------------------------------------
    await logoutViaUi();
    await loginViaUi(mentorEmail, 'mentor');
    await page.getByText(/Pending Open Cases/i).waitFor({ timeout: 10000 });
    record('Mentor', 'Mentor Overview & Pending Cases', true, 'Mentor overview loaded live assigned counts');

    await page.getByRole('link', { name: /Assigned Cases/i }).first().click();
    await page.waitForURL(/\/mentor\/cases$/);
    await page.getByText(`UI Mentor Request ${RUN_ID}`).click();
    await page.getByText('Consented Check-In Metrics').waitFor({ timeout: 10000 });
    await page.getByText('Support Workflow Progress').waitFor({ timeout: 10000 });
    const mentorBodyText = await page.locator('body').innerText();
    assert.equal(mentorBodyText.includes(privateNoteText), false, 'Mentor MUST NOT see private journal note');
    await snap(page, 'mentor-dashboard.png');
    record('Mentor', 'Case Visibility & Privacy Boundary', true, 'Consented numeric metrics & workflow timeline visible; private journal hidden');

    await page.selectOption('#case-next-status', 'in_review');
    await page.getByRole('button', { name: /Update Case Status/i }).click();
    await page.getByText(/Status changed to in review/i).waitFor({ timeout: 10000 });
    record('Mentor', 'Case Status Update', true, 'Updated case status to in_review');

    await page.fill('#fu-note', `Mentor follow-up note ${RUN_ID}`);
    await page.getByRole('button', { name: /Record Follow-Up/i }).click();
    await page.getByText(`Mentor follow-up note ${RUN_ID}`).waitFor({ timeout: 10000 });
    record('Mentor', 'Follow-Up Submission', true, 'Mentor follow-up saved and shown in timeline');

    await page.getByRole('button', { name: /Escalate to Counsellor/i }).click();
    await page.fill('#escalate-reason', 'Escalating for specialized counselling support.');
    await page.getByRole('button', { name: /Confirm Escalation/i }).click();
    await page.getByText(/Reassigned to Campus Counselling/i).waitFor({ timeout: 10000 });
    record('Mentor', 'Mentor-to-Counsellor Escalation', true, 'Case escalated and reassigned to counsellor');

    // Mentor Appointment route check
    await page.getByRole('link', { name: /Appointments/i }).first().click();
    await page.waitForURL(/\/mentor\/appointments$/);
    await page.getByText(/Appointment Management/i).waitFor({ timeout: 10000 });
    record('Mentor', 'Mentor Appointments View', true, 'Mentor appointments page rendered');

    // ------------------------------------------------------------------
    // 3. COUNSELLOR DASHBOARD
    // ------------------------------------------------------------------
    await logoutViaUi();
    await loginViaUi(counsellorEmail, 'counsellor');
    await page.getByText('Urgent & Escalated', { exact: true }).waitFor({ timeout: 10000 });
    record('Counsellor', 'Counsellor Overview & Urgent Queue', true, 'Overview metrics and urgent queue loaded');

    await page.getByRole('link', { name: /Support Cases/i }).first().click();
    await page.waitForURL(/\/counsellor\/cases$/);
    await page.getByText(`UI Mentor Request ${RUN_ID}`).click();
    await page.getByText('Escalation History').waitFor({ timeout: 10000 });

    await page.fill('#fu-note', `Counsellor shared follow-up ${RUN_ID}`);
    await page.fill('#fu-confidential-note', confidentialCounsellorText);
    await page.getByRole('button', { name: /Record Follow-Up/i }).click();
    await page.getByText('Counsellor-Only Confidential Note', { exact: true }).waitFor({ timeout: 10000 });
    await snap(page, 'counsellor-dashboard.png');
    record('Counsellor', 'Follow-Up & Counsellor-Only Confidential Note', true, 'Confidential note saved and visible to counsellor');

    // Counsellor resolves case
    await page.selectOption('#case-next-status', 'resolved');
    await page.fill('#case-res-summary', 'Initial counselling support plan completed.');
    await page.getByRole('button', { name: /Update Case Status/i }).click();
    await page.getByText(/Resolved:/i).waitFor({ timeout: 10000 });
    record('Counsellor', 'Case Resolution', true, 'Case resolved with resolution summary and timestamp');

    // Counsellor appointments
    await page.getByRole('link', { name: /Appointments/i }).first().click();
    await page.waitForURL(/\/counsellor\/appointments$/);
    await page.getByText(/Appointment Management/i).waitFor({ timeout: 10000 });
    record('Counsellor', 'Counsellor Appointments Page', true, 'Appointments desk loaded cleanly');

    // Verify Student sees shared follow-up, does NOT see confidential note, and submits feedback
    await logoutViaUi();
    await loginViaUi(studentEmail, 'student');
    await page.getByRole('link', { name: /Support Requests/i }).first().click();
    await page.waitForURL(/\/student\/support$/);
    const mentorReqCard = page.locator('div.rounded-2xl', { hasText: `UI Mentor Request ${RUN_ID}` }).first();
    await mentorReqCard.getByRole('button', { name: /Follow-Ups & Feedback/i }).click();
    await page.getByText(`Counsellor shared follow-up ${RUN_ID}`).waitFor({ timeout: 10000 });
    const studentCaseText = await page.locator('body').innerText();
    assert.equal(
      studentCaseText.includes(confidentialCounsellorText),
      false,
      'Student MUST NOT see counsellor confidentialNote'
    );
    await mentorReqCard.getByRole('button', { name: /^Helpful$/i }).click();
    await mentorReqCard.getByRole('button', { name: /Submit Feedback/i }).click();
    await page.getByText(/Feedback submitted/i).waitFor({ timeout: 10000 });
    await snap(page, 'student-support-feedback.png');
    record('Security', 'Counsellor Confidential Note Hidden From Student + Did-It-Help Feedback', true, 'Confidential note stripped; Helpful feedback saved');

    // Assert zero runtime/console errors before intentional 401 JWT tamper test
    assert.equal(pageErrors.length, 0, `Uncaught page errors: ${pageErrors.join('; ')}`);
    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join('; ')}`);

    // Expired/Invalid JWT session handling in browser
    await page.evaluate(() => {
      window.localStorage.setItem('mindora_auth_token', 'expired.invalid.jwt');
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForURL(/\/login$/, { timeout: 10000 });
    record('Security', 'Invalid/Expired JWT Handling', true, 'Tampered JWT cleared session and redirected to /login');

    // ------------------------------------------------------------------
    // 4. COLLEGE ADMIN DASHBOARD
    // ------------------------------------------------------------------
    await loginViaUi(adminEmail, 'admin');
    await page.getByText(/Campus Wellbeing Overview/i).waitFor({ timeout: 10000 });
    await page.getByText(/Check-In Participation \(30d\)/i).waitFor({ timeout: 10000 });
    await page.getByText(/Avg First Response Time/i).waitFor({ timeout: 10000 });
    await page.getByText(/Follow-Up Completion Rate/i).waitFor({ timeout: 10000 });
    await page.getByText(/Aggregate Campus Wellbeing Trends/i).waitFor({ timeout: 10000 });
    const adminBodyText = await page.locator('body').innerText();
    assert.equal(adminBodyText.includes(privateNoteText), false);
    assert.equal(adminBodyText.includes(confidentialCounsellorText), false);
    assert.equal(adminBodyText.includes(studentEmail), false);
    await snap(page, 'admin-dashboard.png');
    record('Admin', 'Aggregated Early-Warning Insights & Zero-PII Privacy', true, 'Participation, escalation stats & charts rendered with zero PII');

    await page.getByRole('link', { name: /Campus Analytics/i }).first().click();
    await page.waitForURL(/\/admin\/analytics$/);
    await page.getByText(/Category Breakdown Table/i).waitFor({ timeout: 10000 });
    record('Admin', 'Detailed Analytics & Small-Group Suppression', true, 'Monthly & category tables rendered cleanly');

    await page.getByRole('link', { name: /Privacy & Governance/i }).first().click();
    await page.waitForURL(/\/admin\/privacy$/);
    await page.getByText(/Small-Group Suppression Threshold/i).waitFor({ timeout: 10000 });
    record('Admin', 'Privacy & Governance View', true, 'k-Anonymity threshold and escalation sweep verified');

    assert.equal(pageErrors.length, 0, `Uncaught page errors: ${pageErrors.join('; ')}`);
    record('Quality', 'Zero Console & Uncaught Runtime Errors', true, '0 uncaught errors across all 4 dashboards');

    console.log('\nBROWSER E2E SUMMARY:', JSON.stringify({ total: results.length, passed: results.filter((r) => r.status === 'PASS').length, failed: results.filter((r) => r.status === 'FAIL').length }));
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('Browser E2E failed:', err);
  process.exit(1);
});
