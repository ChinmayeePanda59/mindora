import { useEffect, useState } from 'react';
import { CheckCircle2, Server, Sparkles, ShieldCheck } from 'lucide-react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import { authApi } from '../../api/authApi.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { ROLE_META } from '../../config/navigation.js';

export function WorkspaceShellView({ sectionTitle, sectionDescription, plannedModules = [] }) {
  const { user } = useAuth();
  const [health, setHealth] = useState(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState('');
  const [infoModalOpen, setInfoModalOpen] = useState(false);

  const loadHealth = async () => {
    setHealthLoading(true);
    setHealthError('');
    try {
      const data = await authApi.getHealth();
      setHealth(data);
    } catch (err) {
      setHealthError(err?.message || 'Unable to inspect backend health status.');
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  const roleMeta = ROLE_META[user?.role] || ROLE_META.student;

  return (
    <div className="space-y-6">
      {/* Welcome / Role Status Card */}
      <Card className="bg-gradient-to-r from-white via-lavender-50/55 to-softblue-50/55">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={roleMeta.badgeTone}>{roleMeta.label} Shell</Badge>
              <Badge tone="blue">Phase 4 Navigation Ready</Badge>
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">{sectionTitle}</h2>
            <p className="text-sm text-slate-600 max-w-2xl">{sectionDescription}</p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Button variant="outline" size="sm" onClick={() => setInfoModalOpen(true)}>
              View Access Scope
            </Button>
          </div>
        </div>
      </Card>

      {/* Live Backend Health & AI Config Check */}
      {healthLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : healthError ? (
        <ErrorMessage title="Backend status check failed" message={healthError} onRetry={loadHealth} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card hoverable>
            <CardHeader
              title="Backend API & Database"
              subtitle="Live status from GET /api/health"
              action={
                <Badge tone={health?.database?.connected ? 'emerald' : 'amber'} dot>
                  {health?.database?.connected
                    ? 'MongoDB Connected'
                    : health?.database?.configured
                      ? 'Connecting / Unavailable'
                      : 'MONGO_URI Not Set'}
                </Badge>
              }
            />
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <Server className="h-4 w-4 text-lavender-600 shrink-0" />
              <span>
                {health?.service || 'MINDORA API'} is reachable and enforcing JWT + RBAC guards.
              </span>
            </div>
          </Card>

          <Card hoverable>
            <CardHeader
              title="Google Gemini Integration"
              subtitle="Configured safely on the backend only"
              action={
                <Badge tone={health?.ai?.configured ? 'emerald' : 'slate'} dot>
                  {health?.ai?.configured ? `Ready (${health?.ai?.model})` : 'API Key Not Set'}
                </Badge>
              }
            />
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <Sparkles className="h-4 w-4 text-softblue-600 shrink-0" />
              <span>
                {health?.ai?.configured
                  ? 'Gemini AI suggestions are ready for Phase 5 dashboards.'
                  : 'Add GEMINI_API_KEY in server/.env when ready; AI endpoints fail gracefully without fake output.'}
              </span>
            </div>
          </Card>
        </div>
      )}

      {/* Phase 5 Module Readiness */}
      <Card>
        <CardHeader
          title="Phase 5 Feature Modules for This Section"
          subtitle="Backend REST endpoints are verified; interactive Phase 5 screens will connect here next."
        />

        {plannedModules.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="Shell route verified"
            description="Role-based protection, sidebar navigation, and API authentication are active for this workspace."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {plannedModules.map((mod) => (
              <div
                key={mod.name}
                className="rounded-2xl border border-lavender-100 bg-surface-canvas p-4 space-y-1.5"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <CheckCircle2 className="h-4 w-4 text-lavender-600 shrink-0" />
                  <span>{mod.name}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{mod.endpoint}</p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        isOpen={infoModalOpen}
        onClose={() => setInfoModalOpen(false)}
        title="Role & Privacy Boundaries"
        subtitle={`Active account: ${user?.email || ''}`}
        footer={
          <Button variant="primary" size="sm" onClick={() => setInfoModalOpen(false)}>
            Got it
          </Button>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          <p>
            You are signed in as <strong className="text-slate-900">{roleMeta.label}</strong>.
            Protected routes automatically restrict access to routes authorized for your role.
          </p>
          <p>
            All API requests attach your JWT Bearer token via the central Axios client, and expired
            or invalid sessions automatically return you to sign-in.
          </p>
        </div>
      </Modal>
    </div>
  );
}
