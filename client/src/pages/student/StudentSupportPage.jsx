import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LifeBuoy, Lock, MessageSquare, ShieldAlert, Star, UserCheck } from 'lucide-react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { InputField, SelectField, TextAreaField } from '../../components/common/FormInputs.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import { HelpNowModal } from '../../components/support/HelpNowModal.jsx';
import { CaseWorkflowTimeline } from '../../components/support/CaseWorkflowTimeline.jsx';
import { supportApi } from '../../api/supportApi.js';
import { useNotifications } from '../../context/NotificationContext.jsx';
import {
  CASE_STATUS_META,
  CONCERN_CATEGORY_OPTIONS,
  URGENCY_META,
  URGENCY_OPTIONS,
  formatCategory,
  formatDateTime,
} from '../../utils/formatters.js';

const HELPFULNESS_CHOICES = [
  { value: 'helpful', label: 'Helpful' },
  { value: 'somewhat_helpful', label: 'Somewhat helpful' },
  { value: 'not_helpful', label: 'Not helpful' },
];

export function StudentSupportPage() {
  const { notify } = useNotifications();
  const [searchParams] = useSearchParams();
  const initialPath = searchParams.get('path') === 'counsellor' ? 'counsellor' : 'mentor';

  const [cases, setCases] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  // New support request form
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'academic_stress',
    urgency: 'moderate',
    requestedPath: initialPath,
    description: '',
    shareRecentCheckIns: false,
    consentToAiSummary: false,
  });

  useEffect(() => {
    const paramPath = searchParams.get('path');
    if (paramPath === 'mentor' || paramPath === 'counsellor') {
      setForm((prev) => ({ ...prev, requestedPath: paramPath }));
    }
  }, [searchParams]);

  // Expanded case follow-ups & feedback
  const [selectedCaseId, setSelectedCaseId] = useState(null);
  const [followUps, setFollowUps] = useState([]);
  const [loadingFollowUps, setLoadingFollowUps] = useState(false);
  const [feedbackForm, setFeedbackForm] = useState({
    helpfulness: 'helpful',
    comment: '',
    stillNeedsSupport: false,
  });
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const loadCases = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [caseRes, staffRes] = await Promise.all([
        supportApi.listCases(),
        supportApi.getStaffOptions().catch(() => ({ staff: [] })),
      ]);
      setCases(caseRes.cases || []);
      setMentors((staffRes.staff || []).filter((s) => s.role === 'mentor'));
    } catch (err) {
      setError(err?.message || 'Unable to load your support requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  const handleCreateCase = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      notify({
        type: 'error',
        title: 'Required fields missing',
        message: 'Please include both a title and a description of your concern.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await supportApi.createCase({
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
      });
      notify({
        type: 'success',
        title: `Request ${res.supportCase.caseCode} submitted`,
        message: res.assignment?.assigned
          ? `Assigned to ${res.assignment.assigneeName}.`
          : 'Queued for campus support intake.',
      });
      setForm((p) => ({ ...p, title: '', description: '' }));
      await loadCases();
    } catch (err) {
      notify({
        type: 'error',
        title: 'Submission failed',
        message: err?.message || 'Unable to submit support request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleCase = async (caseId) => {
    if (selectedCaseId === caseId) {
      setSelectedCaseId(null);
      return;
    }
    setSelectedCaseId(caseId);
    setLoadingFollowUps(true);
    try {
      const res = await supportApi.listFollowUps(caseId);
      setFollowUps(res.followUps || []);
    } catch (err) {
      notify({ type: 'error', title: 'Could not load follow-ups', message: err?.message });
    } finally {
      setLoadingFollowUps(false);
    }
  };

  const handleFeedbackSubmit = async (e, caseId) => {
    e.preventDefault();
    setSubmittingFeedback(true);
    try {
      await supportApi.submitFeedback(caseId, {
        helpfulness: feedbackForm.helpfulness,
        comment: feedbackForm.comment.trim(),
        stillNeedsSupport: feedbackForm.stillNeedsSupport,
      });
      notify({
        type: 'success',
        title: 'Feedback submitted',
        message: feedbackForm.stillNeedsSupport
          ? 'Your case remains open for continued support.'
          : 'Thank you for letting us know whether this support helped.',
      });
      setFeedbackForm({ helpfulness: 'helpful', comment: '', stillNeedsSupport: false });
      await loadCases();
    } catch (err) {
      notify({ type: 'error', title: 'Feedback error', message: err?.message });
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const mentorCase = cases.find((c) => c.requestedPath === 'mentor');
  const featuredMentor = mentorCase?.assignedTo || mentors[0];

  return (
    <div className="space-y-6">
      {/* Top Row: Urgent Help + Faculty Mentorship Connection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 via-white to-lavender-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-rose-700 font-semibold text-sm">
              <ShieldAlert className="h-4.5 w-4.5 shrink-0" />
              <span>Urgent Human Support</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">
              Immediate Counsellor priority routing &amp; 24/7 crisis contacts—works independently of AI.
            </p>
          </div>
          <Button variant="danger" leftIcon={LifeBuoy} onClick={() => setHelpOpen(true)}>
            I Need Help Now
          </Button>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-softblue-200 bg-gradient-to-r from-softblue-50/70 via-white to-lavender-50/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-softblue-700 font-semibold text-sm">
              <UserCheck className="h-4.5 w-4.5 shrink-0" />
              <span>Connect with My Faculty Mentor</span>
            </div>
            {featuredMentor ? (
              <p className="text-xs sm:text-sm text-slate-600">
                <strong>{featuredMentor.name}</strong>
                {featuredMentor.department ? ` • ${featuredMentor.department}` : ''}
                {featuredMentor.specialization ? ` (${featuredMentor.specialization})` : ''}
                {mentorCase && (
                  <>
                    {' '}• Status:{' '}
                    <span className="font-semibold text-lavender-700">
                      {mentorCase.firstRespondedAt
                        ? 'Responded'
                        : mentorCase.assignedTo
                          ? 'Assigned'
                          : 'Pending'}
                    </span>
                  </>
                )}
              </p>
            ) : (
              <p className="text-xs sm:text-sm text-slate-600">
                Request confidential guidance from an assigned Faculty Mentor—only consented check-in metrics are shared.
              </p>
            )}
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setForm((p) => ({ ...p, requestedPath: 'mentor' }));
              document.getElementById('case-title')?.focus();
            }}
          >
            Select Mentor Path
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* New Support Request */}
        <Card className="lg:col-span-5">
          <CardHeader
            title="Confidential Support Request"
            subtitle="You control what information is shared with staff"
          />
          <form onSubmit={handleCreateCase} className="space-y-4">
            <InputField
              id="case-title"
              label="Subject"
              placeholder="e.g., Struggling to keep up with lab deadlines"
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SelectField
                id="case-category"
                label="Concern category"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                options={CONCERN_CATEGORY_OPTIONS}
              />
              <SelectField
                id="case-urgency"
                label="Urgency"
                value={form.urgency}
                onChange={(e) => setForm((p) => ({ ...p, urgency: e.target.value }))}
                options={URGENCY_OPTIONS}
              />
            </div>

            <SelectField
              id="case-path"
              label="Who would you like to reach?"
              value={form.requestedPath}
              onChange={(e) => setForm((p) => ({ ...p, requestedPath: e.target.value }))}
              options={[
                { value: 'mentor', label: 'Faculty Mentor (Academic & early guidance)' },
                { value: 'counsellor', label: 'Campus Counsellor (Confidential support)' },
              ]}
            />

            <TextAreaField
              id="case-desc"
              label="Your message to the support team"
              rows={4}
              placeholder="Share what kind of support would help most right now..."
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              required
            />

            {/* Explicit Privacy & Consent Transparency Box */}
            <div className="space-y-2.5 rounded-2xl border border-lavender-100 bg-lavender-50/50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Lock className="h-3.5 w-3.5 text-lavender-600" />
                <span>What You Share vs. What Stays Private</span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                <strong>Always shared:</strong> Your name, department, concern category, and message above.{' '}
                <strong>Always private:</strong> Your personal daily check-in journal notes are never shared.
              </p>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.shareRecentCheckIns}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, shareRecentCheckIns: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-lavender-300 text-lavender-600"
                />
                <span>
                  Consent to share numeric mood/stress scores from my last 7 check-ins (optional).
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.consentToAiSummary}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, consentToAiSummary: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-lavender-300 text-lavender-600"
                />
                <span>
                  Consent to generate an informational Gemini summary for my assigned responder (optional).
                </span>
              </label>
            </div>

            <Button type="submit" loading={submitting} className="w-full">
              Submit Support Request
            </Button>
          </form>
        </Card>

        {/* Previous Support Requests */}
        <Card className="lg:col-span-7">
          <CardHeader
            title="My Support Requests"
            subtitle="Track assignment, workflow milestones, follow-ups, and share feedback"
          />

          {error && <ErrorMessage message={error} onRetry={loadCases} className="mb-4" />}

          {loading ? (
            <SkeletonCard lines={4} />
          ) : cases.length === 0 ? (
            <EmptyState
              icon={LifeBuoy}
              title="No support requests yet"
              description="Whenever you need academic mentoring or personal counselling, your requests and their follow-up timelines appear here."
            />
          ) : (
            <div className="space-y-3">
              {cases.map((item) => {
                const statusMeta = CASE_STATUS_META[item.status] || CASE_STATUS_META.open;
                const urgMeta = URGENCY_META[item.urgency] || URGENCY_META.moderate;
                const isExpanded = selectedCaseId === item._id;

                return (
                  <div
                    key={item._id}
                    className="rounded-2xl border border-lavender-100 bg-surface-canvas/70 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="lavender">{item.caseCode}</Badge>
                          <Badge tone={statusMeta.tone} dot>
                            {statusMeta.label}
                          </Badge>
                          <Badge tone={urgMeta.tone}>{urgMeta.label}</Badge>
                          {item.autoEscalated48h && <Badge tone="rose">48h Auto-Escalated</Badge>}
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                        <p className="text-xs text-slate-500">
                          {formatCategory(item.category)} • Assigned:{' '}
                          {item.assignedTo?.name
                            ? `${item.assignedTo.name} (${item.assignedRole || item.requestedPath})`
                            : `Pending ${item.requestedPath} intake`}{' '}
                          • Opened {formatDateTime(item.createdAt)}
                        </p>
                      </div>

                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={MessageSquare}
                        onClick={() => handleToggleCase(item._id)}
                      >
                        {isExpanded ? 'Hide Details' : 'Follow-Ups & Feedback'}
                      </Button>
                    </div>

                    {isExpanded && (
                      <div className="pt-3 border-t border-lavender-100 space-y-4">
                        <CaseWorkflowTimeline
                          supportCase={item}
                          followUpsCount={followUps.length}
                        />

                        <p className="text-xs sm:text-sm text-slate-700 bg-white rounded-xl p-3 border border-lavender-100">
                          {item.description}
                        </p>

                        {/* Follow-up history */}
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-800">Staff Follow-Up Updates</p>
                          {loadingFollowUps ? (
                            <SkeletonCard lines={2} />
                          ) : followUps.length === 0 ? (
                            <p className="text-xs text-slate-500">
                              No staff follow-up notes logged yet. Unanswered ordinary cases escalate automatically after 48 hours.
                            </p>
                          ) : (
                            followUps.map((fu) => (
                              <div
                                key={fu._id}
                                className="rounded-xl bg-white border border-lavender-100 p-3 text-xs space-y-1"
                              >
                                <div className="flex justify-between text-slate-500">
                                  <span className="font-semibold text-slate-800">
                                    {fu.authorId?.name || fu.authorRole} ({fu.authorRole})
                                  </span>
                                  <span>{formatDateTime(fu.createdAt)}</span>
                                </div>
                                <p className="text-slate-700">{fu.note}</p>
                              </div>
                            ))
                          )}
                        </div>

                        {/* Track 02 "Did it help?" Feedback */}
                        <form
                          onSubmit={(e) => handleFeedbackSubmit(e, item._id)}
                          className="rounded-xl bg-white border border-lavender-100 p-3.5 space-y-3"
                        >
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                            <Star className="h-3.5 w-3.5 text-lavender-600" />
                            <span>Did it help?</span>
                          </div>

                          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Did this support help?">
                            {HELPFULNESS_CHOICES.map((choice) => {
                              const active = feedbackForm.helpfulness === choice.value;
                              return (
                                <button
                                  key={choice.value}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() =>
                                    setFeedbackForm((p) => ({
                                      ...p,
                                      helpfulness: choice.value,
                                      stillNeedsSupport:
                                        choice.value === 'not_helpful' ? true : p.stillNeedsSupport,
                                    }))
                                  }
                                  className={`py-2 px-2.5 rounded-xl border text-xs font-medium transition-colors ${
                                    active
                                      ? 'border-lavender-600 bg-lavender-50 text-lavender-900 ring-2 ring-lavender-200'
                                      : 'border-lavender-100 bg-surface-canvas text-slate-600 hover:bg-lavender-50/40'
                                  }`}
                                >
                                  {choice.label}
                                </button>
                              );
                            })}
                          </div>

                          <TextAreaField
                            id={`fb-comment-${item._id}`}
                            label="Optional feedback message"
                            placeholder="Share what worked or if you need something different..."
                            rows={2}
                            value={feedbackForm.comment}
                            onChange={(e) =>
                              setFeedbackForm((p) => ({ ...p, comment: e.target.value }))
                            }
                          />

                          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={feedbackForm.stillNeedsSupport}
                              onChange={(e) =>
                                setFeedbackForm((p) => ({
                                  ...p,
                                  stillNeedsSupport: e.target.checked,
                                }))
                              }
                              className="h-4 w-4 rounded border-lavender-300 text-lavender-600"
                            />
                            <span>I still need support (keeps or reopens this case)</span>
                          </label>

                          <Button type="submit" size="sm" loading={submittingFeedback}>
                            Submit Feedback
                          </Button>
                        </form>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <HelpNowModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} onCaseCreated={loadCases} />
    </div>
  );
}
