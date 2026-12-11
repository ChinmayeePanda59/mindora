import { useCallback, useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import { adminApi } from '../../api/adminApi.js';
import { supportApi } from '../../api/supportApi.js';
import { useNotifications } from '../../context/NotificationContext.jsx';

export function AdminPrivacyPage() {
  const { notify } = useNotifications();
  const [privacy, setPrivacy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [runningEscalation, setRunningEscalation] = useState(false);

  const loadPrivacy = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.getAnalytics({ months: 6 });
      setPrivacy(res.analytics?.privacy);
    } catch (err) {
      setError(err?.message || 'Unable to verify privacy policy telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPrivacy();
  }, [loadPrivacy]);

  const handleRunEscalation = async () => {
    setRunningEscalation(true);
    try {
      const res = await supportApi.escalateOverdue();
      notify({
        type: res.escalatedCount > 0 ? 'warning' : 'info',
        title: '48-hour escalation check complete',
        message: res.message,
      });
    } catch (err) {
      notify({ type: 'error', title: 'Escalation check failed', message: err?.message });
    } finally {
      setRunningEscalation(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Privacy & Anonymity Governance"
          subtitle="Technical guarantees enforced on /api/admin/analytics"
          action={<Badge tone="emerald">k-Anonymity Active</Badge>}
        />

        {error && <ErrorMessage message={error} onRetry={loadPrivacy} className="mb-4" />}

        {loading ? (
          <SkeletonCard lines={3} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-lavender-100 bg-surface-canvas p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Lock className="h-4 w-4 text-lavender-600" />
                <span>Small-Group Suppression Threshold</span>
              </div>
              <p className="text-2xl font-bold text-lavender-700">
                &lt; {privacy?.suppressionThreshold ?? 5} cases
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">{privacy?.note}</p>
            </div>

            <div className="rounded-2xl border border-softblue-100 bg-softblue-50/40 p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-softblue-600" />
                <span>Zero Individual Exposure</span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                Admin routes never query or serialize student names, emails, individual check-in
                histories, personal reflection notes, or private case messages.
              </p>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Support Accountability Sweep"
          subtitle="Ensure unanswered open cases older than 48 hours are escalated to Counselling without exposing student details to Admin"
        />
        <Button variant="secondary" loading={runningEscalation} onClick={handleRunEscalation}>
          Run 48-Hour Unanswered Escalation Sweep
        </Button>
      </Card>
    </div>
  );
}
