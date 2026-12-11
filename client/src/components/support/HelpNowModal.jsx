import { useState } from 'react';
import { PhoneCall, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { Modal } from '../common/Modal.jsx';
import { Button } from '../common/Button.jsx';
import { InputField, TextAreaField } from '../common/FormInputs.jsx';
import { ErrorMessage } from '../common/ErrorMessage.jsx';
import { Badge } from '../common/Badge.jsx';
import { supportApi } from '../../api/supportApi.js';
import { useNotifications } from '../../context/NotificationContext.jsx';

export function HelpNowModal({ isOpen, onClose, onCaseCreated = null }) {
  const { notify } = useNotifications();
  const [title, setTitle] = useState('Immediate Support Needed');
  const [description, setDescription] = useState('');
  const [shareRecentCheckIns, setShareRecentCheckIns] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdResult, setCreatedResult] = useState(null);

  const resetAndClose = () => {
    setError('');
    setCreatedResult(null);
    setDescription('');
    onClose?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!description.trim()) {
      setError('Please share briefly what is happening so a campus counsellor can support you.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await supportApi.createCase({
        title: title.trim() || 'Immediate Support Requested (I Need Help Now)',
        description: description.trim(),
        isEmergency: true,
        requestedPath: 'counsellor',
        shareRecentCheckIns,
        consentToAiSummary: false,
      });

      setCreatedResult(data);
      notify({
        type: 'success',
        title: `Urgent case ${data.supportCase.caseCode} created`,
        message: 'Routed to campus counselling support.',
      });
      onCaseCreated?.(data.supportCase);
    } catch (err) {
      setError(err?.message || 'Could not submit urgent request. Please contact 24/7 campus safety directly.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={resetAndClose}
      title="I Need Help Now"
      subtitle="Immediate human support routing & 24/7 crisis contacts"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        {/* Always-available verified crisis contact banner */}
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 space-y-2">
          <div className="flex items-center gap-2 text-rose-800 font-semibold text-sm">
            <PhoneCall className="h-4 w-4 shrink-0" />
            <span>If you are in immediate physical danger</span>
          </div>
          <p className="text-xs text-rose-900 leading-relaxed">
            Please contact local emergency services or Campus Security right away. You can also reach
            24/7 crisis helplines: <strong>988</strong> (US/Canada) or <strong>Tele-MANAS 14416</strong> (India).
          </p>
        </div>

        {createdResult ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-5 space-y-3">
            <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <span>Urgent Support Case Recorded</span>
              <Badge tone="rose">{createdResult.supportCase.caseCode}</Badge>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              {createdResult.assignment?.assigned
                ? `Routed directly to ${createdResult.assignment.assigneeName} (${createdResult.assignment.assigneeRole}).`
                : createdResult.assignment?.note || 'Queued in urgent counsellor intake.'}
            </p>
            {createdResult.crisisResources?.map((res) => (
              <div
                key={res.id}
                className="rounded-xl bg-white border border-emerald-200 p-3 text-xs text-slate-700"
              >
                <p className="font-semibold text-slate-900">{res.name}</p>
                <p className="mt-0.5">{res.accessMethod}</p>
              </div>
            ))}
            <div className="pt-1 flex justify-end">
              <Button variant="primary" size="sm" onClick={resetAndClose}>
                Return to workspace
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && <ErrorMessage title="Submission error" message={error} onDismiss={() => setError('')} />}

            <InputField
              id="help-now-title"
              label="Brief subject"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />

            <TextAreaField
              id="help-now-desc"
              label="What would you like our counselling team to know right now?"
              placeholder="Share what you are going through or how we can reach you safely..."
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />

            <label className="flex items-start gap-2.5 rounded-xl border border-lavender-100 bg-lavender-50/50 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={shareRecentCheckIns}
                onChange={(e) => setShareRecentCheckIns(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-lavender-300 text-lavender-600 focus:ring-lavender-400"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                Consent to share my recent numeric mood/stress check-in scores (excluding private
                reflection notes) with the assigned counsellor.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <Button variant="outline" onClick={resetAndClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                loading={submitting}
                leftIcon={ShieldAlert}
              >
                Send Urgent Request
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
