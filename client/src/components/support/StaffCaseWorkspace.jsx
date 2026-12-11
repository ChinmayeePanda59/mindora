import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  FolderKanban,
  Lock,
  MessageSquarePlus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Star,
} from 'lucide-react';
import { Card, CardHeader } from '../common/Card.jsx';
import { Badge } from '../common/Badge.jsx';
import { Button } from '../common/Button.jsx';
import { InputField, SelectField, TextAreaField } from '../common/FormInputs.jsx';
import { Modal } from '../common/Modal.jsx';
import { EmptyState } from '../common/EmptyState.jsx';
import { ErrorMessage } from '../common/ErrorMessage.jsx';
import { SkeletonCard } from '../common/LoadingState.jsx';
import { CaseWorkflowTimeline } from './CaseWorkflowTimeline.jsx';
import { supportApi } from '../../api/supportApi.js';
import { useNotifications } from '../../context/NotificationContext.jsx';
import {
  CASE_STATUS_META,
  FOLLOW_UP_OUTCOME_OPTIONS,
  URGENCY_META,
  formatCategory,
  formatDate,
  formatDateTime,
} from '../../utils/formatters.js';

const STATUS_FILTERS = [
  { value: 'all', label: 'All Cases' },
  { value: 'active', label: 'Active / Unresolved' },
  { value: 'urgent', label: 'Urgent & Emergency' },
  { value: 'open', label: 'Open / Pending' },
  { value: 'escalated', label: 'Escalated' },
  { value: 'resolved', label: 'Resolved' },
];

export function StaffCaseWorkspace({ role }) {
  const { notify } = useNotifications();
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected case detail state
  const [selectedId, setSelectedId] = useState(null);
  const [caseDetail, setCaseDetail] = useState(null);
  const [consentedCheckIns, setConsentedCheckIns] = useState(null);
  const [followUps, setFollowUps] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Status update form
  const [nextStatus, setNextStatus] = useState('in_review');
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Escalation modal
  const [escalateOpen, setEscalateOpen] = useState(false);
  const [escalationReason, setEscalationReason] = useState('');
  const [escalating, setEscalating] = useState(false);

  // Follow-up form
  const [fuNote, setFuNote] = useState('');
  const [fuConfidentialNote, setFuConfidentialNote] = useState('');
  const [fuNextDate, setFuNextDate] = useState('');
  const [fuOutcome, setFuOutcome] = useState('check_in_logged');
  const [savingFu, setSavingFu] = useState(false);

  // Overdue 48h check (Counsellor)
  const [checkingOverdue, setCheckingOverdue] = useState(false);

  const loadCases = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const data = await supportApi.listCases();
      const list = data.cases || [];
      setCases(list);
      setSelectedId((prev) => prev || list[0]?._id || null);
    } catch (err) {
      setError(err?.message || 'Unable to load support cases.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCases();
  }, [loadCases]);

  const loadCaseDetail = useCallback(
    async (id, { silent = false } = {}) => {
      if (!id) {
        setCaseDetail(null);
        setConsentedCheckIns(null);
        setFollowUps([]);
        return;
      }
      if (!silent) setDetailLoading(true);
      try {
        const [detailRes, fuRes] = await Promise.all([
          supportApi.getCase(id),
          supportApi.listFollowUps(id),
        ]);
        setCaseDetail(detailRes.supportCase);
        setConsentedCheckIns(detailRes.consentedCheckInSummary);
        setFollowUps(fuRes.followUps || []);
        setNextStatus(detailRes.supportCase?.status || 'in_review');
        setResolutionSummary(detailRes.supportCase?.resolutionSummary || '');
      } catch (err) {
        notify({
          type: 'error',
          title: 'Could not open case',
          message: err?.message || 'Unauthorized or unavailable.',
        });
      } finally {
        if (!silent) setDetailLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    loadCaseDetail(selectedId);
  }, [selectedId, loadCaseDetail]);

  const filteredCases = useMemo(() => {
    return cases.filter((c) => {
      if (statusFilter === 'active' && c.status === 'resolved') return false;
      if (statusFilter === 'urgent' && !c.isEmergency && c.urgency !== 'critical' && c.urgency !== 'high') {
        return false;
      }
      if (['open', 'escalated', 'resolved'].includes(statusFilter) && c.status !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${c.caseCode} ${c.title} ${c.studentId?.name || ''} ${c.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cases, statusFilter, searchQuery]);

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    if (!caseDetail) return;

    if (nextStatus === 'escalated') {
      setEscalateOpen(true);
      return;
    }

    setUpdatingStatus(true);
    try {
      await supportApi.updateCaseStatus(caseDetail._id, {
        status: nextStatus,
        resolutionSummary: nextStatus === 'resolved' ? resolutionSummary.trim() : '',
      });
      notify({
        type: 'success',
        title: `Case ${caseDetail.caseCode} updated`,
        message: `Status changed to ${nextStatus.replace('_', ' ')}.`,
      });
      await Promise.all([
        loadCases({ silent: true }),
        loadCaseDetail(caseDetail._id, { silent: true }),
      ]);
    } catch (err) {
      notify({ type: 'error', title: 'Update failed', message: err?.message });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleEscalateSubmit = async (e) => {
    e.preventDefault();
    if (!caseDetail) return;
    if (!escalationReason.trim()) {
      notify({ type: 'error', title: 'Reason required', message: 'Provide a reason for escalation.' });
      return;
    }
    setEscalating(true);
    try {
      await supportApi.updateCaseStatus(caseDetail._id, {
        status: 'escalated',
        escalationReason: escalationReason.trim(),
      });
      notify({
        type: 'success',
        title: `Case ${caseDetail.caseCode} escalated`,
        message: 'Reassigned to Campus Counselling.',
      });
      setEscalateOpen(false);
      setEscalationReason('');
      await loadCases({ silent: true });
      if (role === 'counsellor') {
        await loadCaseDetail(caseDetail._id, { silent: true });
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      notify({ type: 'error', title: 'Escalation failed', message: err?.message });
    } finally {
      setEscalating(false);
    }
  };

  const handleAddFollowUp = async (e) => {
    e.preventDefault();
    if (!caseDetail || !fuNote.trim()) {
      notify({ type: 'error', title: 'Note required', message: 'Enter a follow-up note.' });
      return;
    }
    setSavingFu(true);
    try {
      await supportApi.addFollowUp(caseDetail._id, {
        note: fuNote.trim(),
        confidentialNote: role === 'counsellor' ? fuConfidentialNote.trim() : '',
        nextFollowUpDate: fuNextDate || null,
        outcome: fuOutcome,
      });
      notify({ type: 'success', title: 'Follow-up logged' });
      setFuNote('');
      setFuConfidentialNote('');
      setFuNextDate('');
      await Promise.all([
        loadCases({ silent: true }),
        loadCaseDetail(caseDetail._id, { silent: true }),
      ]);
    } catch (err) {
      notify({ type: 'error', title: 'Failed to log follow-up', message: err?.message });
    } finally {
      setSavingFu(false);
    }
  };

  const handleRunOverdueEscalation = async () => {
    setCheckingOverdue(true);
    try {
      const res = await supportApi.escalateOverdue();
      notify({
        type: res.escalatedCount > 0 ? 'warning' : 'info',
        title: '48-hour escalation check',
        message: res.message,
      });
      await loadCases();
    } catch (err) {
      notify({ type: 'error', title: 'Escalation check failed', message: err?.message });
    } finally {
      setCheckingOverdue(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter & Actions Bar */}
      <Card padding="p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  statusFilter === f.value
                    ? 'bg-lavender-600 text-white'
                    : 'bg-lavender-50 text-slate-600 hover:bg-lavender-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              aria-label="Search support cases by code, title, or student"
              placeholder="Search case code or student..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="rounded-xl border border-lavender-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-lavender-300"
            />
            {role === 'counsellor' && (
              <Button
                size="sm"
                variant="secondary"
                loading={checkingOverdue}
                onClick={handleRunOverdueEscalation}
              >
                Check 48h Overdue
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={loadCases} leftIcon={RefreshCw}>
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      {error && <ErrorMessage message={error} onRetry={loadCases} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Case Queue */}
        <Card className="lg:col-span-5" padding="p-4">
          <CardHeader
            title={role === 'mentor' ? 'Assigned Support Cases' : 'Counselling Cases & Queue'}
            subtitle={`${filteredCases.length} case(s) shown`}
          />

          {loading ? (
            <SkeletonCard lines={4} />
          ) : filteredCases.length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No matching cases"
              description="No support cases match the current filter."
            />
          ) : (
            <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
              {filteredCases.map((c) => {
                const statusMeta = CASE_STATUS_META[c.status] || CASE_STATUS_META.open;
                const urgMeta = URGENCY_META[c.urgency] || URGENCY_META.moderate;
                const isSelected = selectedId === c._id;

                return (
                  <button
                    key={c._id}
                    type="button"
                    onClick={() => setSelectedId(c._id)}
                    className={`w-full text-left rounded-2xl border p-3.5 transition-all space-y-1.5 ${
                      isSelected
                        ? 'border-lavender-400 bg-gradient-to-r from-lavender-50 to-softblue-50/70 shadow-xs'
                        : 'border-lavender-100 bg-white hover:bg-lavender-50/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-xs font-bold text-lavender-800">{c.caseCode}</span>
                      <div className="flex items-center gap-1">
                        {c.isEmergency && <Badge tone="rose">Help Now</Badge>}
                        <Badge tone={urgMeta.tone}>{urgMeta.label}</Badge>
                        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                      </div>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 line-clamp-1">{c.title}</p>
                    <p className="text-xs text-slate-500">
                      {c.studentId?.name || 'Student'} • {formatCategory(c.category)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        {/* Case Detail Panel */}
        <div className="lg:col-span-7 space-y-6">
          {detailLoading ? (
            <SkeletonCard lines={6} />
          ) : !caseDetail ? (
            <Card>
              <EmptyState
                icon={FolderKanban}
                title="Select a support case"
                description="Choose an authorized case from the list to view concern details, consented check-in trends, and follow-ups."
              />
            </Card>
          ) : (
            <>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="lavender">{caseDetail.caseCode}</Badge>
                      <Badge
                        tone={(CASE_STATUS_META[caseDetail.status] || CASE_STATUS_META.open).tone}
                        dot
                      >
                        {(CASE_STATUS_META[caseDetail.status] || CASE_STATUS_META.open).label}
                      </Badge>
                      {caseDetail.isEmergency && (
                        <Badge tone="rose">
                          <ShieldAlert className="h-3 w-3" />
                          Urgent Help Now
                        </Badge>
                      )}
                      {caseDetail.autoEscalated48h && (
                        <Badge tone="amber">48h Auto-Escalated</Badge>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">{caseDetail.title}</h3>
                    <p className="text-xs text-slate-500">
                      Student: <strong>{caseDetail.studentId?.name}</strong>
                      {caseDetail.studentId?.department ? ` (${caseDetail.studentId.department}` : ''}
                      {caseDetail.studentId?.yearOfStudy ? `, ${caseDetail.studentId.yearOfStudy})` : caseDetail.studentId?.department ? ')' : ''}
                      {' '}• Opened {formatDateTime(caseDetail.createdAt)}
                    </p>
                  </div>

                  {role === 'mentor' && caseDetail.status !== 'resolved' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={ArrowUpRight}
                      onClick={() => setEscalateOpen(true)}
                    >
                      Escalate to Counsellor
                    </Button>
                  )}
                </div>

                {/* Concern Description */}
                <div className="mb-4">
                  <CaseWorkflowTimeline
                    supportCase={caseDetail}
                    followUpsCount={followUps.length}
                  />
                </div>

                <div className="rounded-2xl border border-lavender-100 bg-surface-canvas p-4 space-y-2 mb-4">
                  <p className="text-xs font-semibold text-slate-700">Student Concern Description</p>
                  <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                    {caseDetail.description}
                  </p>
                </div>

                {/* Gemini Concern Summary (Consent-Gated) */}
                <div className="rounded-2xl border border-lavender-100 bg-lavender-50/50 p-4 space-y-2 mb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-lavender-900 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-lavender-600" />
                      AI Concern Summary
                    </span>
                    <Badge tone={caseDetail.aiSummary?.status === 'generated' ? 'lavender' : 'slate'}>
                      {caseDetail.aiSummary?.status?.replace('_', ' ') || 'not requested'}
                    </Badge>
                  </div>

                  {caseDetail.aiSummary?.status === 'generated' ? (
                    <div className="space-y-1.5 text-xs text-slate-700">
                      <p>{caseDetail.aiSummary.summaryText}</p>
                      {caseDetail.aiSummary.keyThemes?.length > 0 && (
                        <p>
                          <strong>Themes:</strong> {caseDetail.aiSummary.keyThemes.join(', ')}
                        </p>
                      )}
                      {caseDetail.aiSummary.suggestedFirstStep && (
                        <p>
                          <strong>Suggested opening:</strong> {caseDetail.aiSummary.suggestedFirstStep}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-500 pt-1">
                        {caseDetail.aiSummary.disclaimer}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">
                      {caseDetail.aiSummary?.reason ||
                        'Student did not consent to AI summary generation, or Gemini is not configured.'}
                    </p>
                  )}
                </div>

                {/* Consented Numeric Check-Ins Only */}
                <div className="rounded-2xl border border-softblue-100 bg-softblue-50/40 p-4 space-y-2 mb-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-softblue-600" />
                      Consented Check-In Metrics (Notes Always Private)
                    </span>
                  </div>
                  {consentedCheckIns && consentedCheckIns.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {consentedCheckIns.map((chk) => (
                        <div
                          key={chk._id}
                          className="rounded-xl bg-white border border-softblue-100 px-3 py-1.5 text-xs text-slate-700"
                        >
                          <strong>{formatDate(chk.checkInDate)}:</strong> Mood {chk.moodScore}/10 • Stress{' '}
                          {chk.stressScore}/10
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600">
                      {caseDetail.shareRecentCheckIns
                        ? 'Student consented, but no recent check-ins are logged yet.'
                        : 'Student chose not to share recent check-in history.'}
                    </p>
                  )}
                </div>

                {/* Timestamps & Escalation History */}
                <div className="space-y-2 pb-4 border-b border-lavender-100">
                  <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      First Response:{' '}
                      {caseDetail.firstRespondedAt
                        ? formatDateTime(caseDetail.firstRespondedAt)
                        : 'Awaiting response'}
                    </span>
                    {caseDetail.resolvedAt && (
                      <span>Resolved: {formatDateTime(caseDetail.resolvedAt)}</span>
                    )}
                  </div>
                  {caseDetail.escalationHistory?.length > 0 && (
                    <div className="rounded-xl bg-amber-50/70 border border-amber-100 p-2.5 text-xs text-amber-900 space-y-1">
                      <p className="font-semibold">Escalation History</p>
                      {caseDetail.escalationHistory.map((ev, idx) => (
                        <p key={idx}>
                          {ev.type === 'auto_48h' ? 'Automatic 48h escalation' : 'Staff escalation'} •{' '}
                          {formatDateTime(ev.escalatedAt)}
                          {ev.reason ? ` — ${ev.reason}` : ''}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                {/* Status Update Controls */}
                <form onSubmit={handleStatusUpdate} className="pt-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <SelectField
                      id="case-next-status"
                      label="Case status"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      options={[
                        { value: 'open', label: 'Open' },
                        { value: 'in_review', label: 'In Review' },
                        { value: 'follow_up_scheduled', label: 'Follow-Up Scheduled' },
                        { value: 'escalated', label: 'Escalated to Counsellor' },
                        { value: 'resolved', label: 'Resolved' },
                      ]}
                    />
                    {nextStatus === 'resolved' && (
                      <InputField
                        id="case-res-summary"
                        label="Resolution summary"
                        placeholder="Brief closing note..."
                        value={resolutionSummary}
                        onChange={(e) => setResolutionSummary(e.target.value)}
                      />
                    )}
                  </div>
                  <Button type="submit" size="sm" loading={updatingStatus}>
                    Update Case Status
                  </Button>
                </form>
              </Card>

              {/* Follow-Up Logging & Timeline */}
              <Card>
                <CardHeader
                  title="Follow-Up Records"
                  subtitle="Unresolved cases stay open until explicitly resolved"
                />

                <div className="space-y-2.5 mb-5">
                  {followUps.length === 0 ? (
                    <p className="text-xs text-slate-500">No follow-ups recorded yet.</p>
                  ) : (
                    followUps.map((fu) => (
                      <div
                        key={fu._id}
                        className="rounded-xl border border-lavender-100 bg-surface-canvas p-3 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap justify-between gap-2 text-slate-500">
                          <span className="font-semibold text-slate-900">
                            {fu.authorId?.name || fu.authorRole} ({fu.authorRole})
                          </span>
                          <span>{formatDateTime(fu.createdAt)}</span>
                        </div>
                        <p className="text-slate-700">{fu.note}</p>
                        {role === 'counsellor' && fu.confidentialNote && (
                          <div className="rounded-lg border border-lavender-200 bg-lavender-50/70 p-2.5 text-xs text-slate-800 space-y-0.5">
                            <span className="inline-flex items-center gap-1 font-semibold text-lavender-900">
                              <Lock className="h-3 w-3" />
                              Counsellor-Only Confidential Note
                            </span>
                            <p>{fu.confidentialNote}</p>
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          <Badge tone="blue">{fu.outcome?.replace(/_/g, ' ')}</Badge>
                          {fu.nextFollowUpDate && (
                            <Badge tone="lavender">
                              Next check-in: {formatDate(fu.nextFollowUpDate)}
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleAddFollowUp}
                  className="rounded-2xl border border-lavender-100 bg-lavender-50/40 p-4 space-y-3"
                >
                  <TextAreaField
                    id="fu-note"
                    label="Log new follow-up note"
                    placeholder="Record outreach, discussion points, or support steps..."
                    rows={3}
                    value={fuNote}
                    onChange={(e) => setFuNote(e.target.value)}
                    required
                  />
                  {role === 'counsellor' && (
                    <TextAreaField
                      id="fu-confidential-note"
                      label="Counsellor-only confidential note (optional)"
                      hint="Strictly restricted to Counsellor role—hidden from students, mentors, and admins."
                      placeholder="Confidential counselling context..."
                      rows={2}
                      value={fuConfidentialNote}
                      onChange={(e) => setFuConfidentialNote(e.target.value)}
                    />
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <SelectField
                      id="fu-outcome"
                      label="Outcome"
                      value={fuOutcome}
                      onChange={(e) => setFuOutcome(e.target.value)}
                      options={FOLLOW_UP_OUTCOME_OPTIONS}
                    />
                    <InputField
                      id="fu-next-date"
                      label="Next follow-up date (optional)"
                      type="date"
                      value={fuNextDate}
                      onChange={(e) => setFuNextDate(e.target.value)}
                    />
                  </div>
                  <Button type="submit" size="sm" loading={savingFu} leftIcon={MessageSquarePlus}>
                    Record Follow-Up
                  </Button>
                </form>

                {caseDetail.studentFeedback?.submittedAt && (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                      <Star className="h-3.5 w-3.5" />
                      <span>
                        Student Feedback:{' '}
                        {caseDetail.studentFeedback.helpfulness
                          ? caseDetail.studentFeedback.helpfulness.replace('_', ' ')
                          : `${caseDetail.studentFeedback.rating}/5`}{' '}
                        • Rating: {caseDetail.studentFeedback.rating}/5 • Felt heard:{' '}
                        {caseDetail.studentFeedback.feltHeard ? 'Yes' : 'No'}
                      </span>
                    </div>
                    {caseDetail.studentFeedback.comment && (
                      <p className="text-slate-700">{caseDetail.studentFeedback.comment}</p>
                    )}
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      </div>

      {/* Escalate Modal */}
      <Modal
        isOpen={escalateOpen}
        onClose={() => setEscalateOpen(false)}
        title="Escalate Case to Campus Counselling"
        subtitle={caseDetail ? `${caseDetail.caseCode} — ${caseDetail.title}` : ''}
      >
        <form onSubmit={handleEscalateSubmit} className="space-y-4">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Escalating reassigns this case to the least-loaded active Campus Counsellor and marks
              status as Escalated.
            </span>
          </div>
          <TextAreaField
            id="escalate-reason"
            label="Escalation reason"
            placeholder="Describe why specialized counselling support is recommended..."
            rows={3}
            value={escalationReason}
            onChange={(e) => setEscalationReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEscalateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={escalating}>
              Confirm Escalation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
