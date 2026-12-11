import { useCallback, useEffect, useState } from 'react';
import { BookOpen, CheckSquare, Plus, Sparkles, Square } from 'lucide-react';
import { Card, CardHeader } from '../../components/common/Card.jsx';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { InputField, SelectField } from '../../components/common/FormInputs.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { ErrorMessage } from '../../components/common/ErrorMessage.jsx';
import { SkeletonCard } from '../../components/common/LoadingState.jsx';
import { wellbeingApi } from '../../api/wellbeingApi.js';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { CONCERN_CATEGORY_OPTIONS } from '../../utils/formatters.js';

export function StudentActionPlansPage() {
  const { notify } = useNotifications();
  const [plans, setPlans] = useState([]);
  const [resources, setResources] = useState([]);
  const [aiRecommendations, setAiRecommendations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Gemini generation state
  const [focusGoal, setFocusGoal] = useState('');
  const [planMode, setPlanMode] = useState('general');
  const [resourceCategory, setResourceCategory] = useState('academic_stress');
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiMessage, setAiMessage] = useState('');

  // Manual plan state
  const [manualTitle, setManualTitle] = useState('');
  const [manualStepsText, setManualStepsText] = useState('');
  const [creatingManual, setCreatingManual] = useState(false);

  // Add step state per plan
  const [newStepMap, setNewStepMap] = useState({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [planRes, resData] = await Promise.all([
        wellbeingApi.getActionPlans(),
        wellbeingApi.getResources(),
      ]);
      setPlans(planRes.plans || []);
      setResources(resData.directory || []);
    } catch (err) {
      setError(err?.message || 'Unable to load action plans and campus resources.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerateAiPlan = async (e) => {
    e.preventDefault();
    setGeneratingAi(true);
    setAiMessage('');
    try {
      const res = await wellbeingApi.generateAiActionPlan({
        focusGoal: focusGoal.trim(),
        mode: planMode,
        save: true,
      });
      notify({
        type: 'success',
        title: 'AI-assisted action plan created',
        message: 'Generated from your recent check-in metrics.',
      });
      setFocusGoal('');
      if (res.plan) {
        setPlans((prev) => [res.plan, ...prev]);
      } else {
        await loadData();
      }
    } catch (err) {
      setAiMessage(
        err?.message ||
          'Gemini AI is not configured or temporarily unavailable. You can still create a personal action plan below.'
      );
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleCreateManual = async (e) => {
    e.preventDefault();
    const steps = manualStepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!manualTitle.trim() || steps.length === 0) {
      notify({
        type: 'error',
        title: 'Missing fields',
        message: 'Provide a title and at least one step (one per line).',
      });
      return;
    }

    setCreatingManual(true);
    try {
      const res = await wellbeingApi.createActionPlan({
        title: manualTitle.trim(),
        steps,
      });
      setPlans((prev) => [res.plan, ...prev]);
      setManualTitle('');
      setManualStepsText('');
      notify({ type: 'success', title: 'Action plan created' });
    } catch (err) {
      notify({ type: 'error', title: 'Error', message: err?.message || 'Could not create plan.' });
    } finally {
      setCreatingManual(false);
    }
  };

  const handleToggleStep = async (planId, step) => {
    try {
      const res = await wellbeingApi.toggleActionStep(planId, step._id, !step.completed);
      setPlans((prev) => prev.map((p) => (p._id === planId ? res.plan : p)));
    } catch (err) {
      notify({ type: 'error', title: 'Update failed', message: err?.message });
    }
  };

  const handleAddStep = async (planId) => {
    const text = (newStepMap[planId] || '').trim();
    if (!text) return;
    try {
      const res = await wellbeingApi.addActionStep(planId, text);
      setPlans((prev) => prev.map((p) => (p._id === planId ? res.plan : p)));
      setNewStepMap((prev) => ({ ...prev, [planId]: '' }));
    } catch (err) {
      notify({ type: 'error', title: 'Could not add step', message: err?.message });
    }
  };

  const handleLoadAiResources = async () => {
    setAiMessage('');
    try {
      const res = await wellbeingApi.getResources({
        includeAi: 'true',
        category: resourceCategory,
      });
      if (res.aiStatus?.available) {
        setAiRecommendations(res.aiRecommendations || []);
        notify({ type: 'success', title: 'Gemini resource suggestions loaded' });
      } else {
        setAiMessage(res.aiStatus?.reason || 'Gemini AI is not configured on the backend.');
      }
    } catch (err) {
      setAiMessage(err?.message || 'Unable to request Gemini recommendations.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Gemini AI Generator */}
        <Card className="lg:col-span-6 bg-gradient-to-br from-white to-lavender-50/70">
          <CardHeader
            title="Gemini AI Action Plan Assistant"
            subtitle="Suggests supportive, non-diagnostic self-care steps from your recent check-ins"
            action={
              <Badge tone="lavender">
                <Sparkles className="h-3 w-3" />
                Gemini
              </Badge>
            }
          />
          <form onSubmit={handleGenerateAiPlan} className="space-y-3.5">
            <SelectField
              id="ai-plan-mode"
              label="Support focus mode"
              value={planMode}
              onChange={(e) => setPlanMode(e.target.value)}
              options={[
                { value: 'general', label: 'General Daily Wellbeing' },
                {
                  value: 'academic_stress',
                  label: 'Academic Stress (Study planning, breaks & pacing)',
                },
              ]}
            />
            <InputField
              id="ai-focus-goal"
              label="Optional focus goal"
              placeholder="e.g., Stay calm during finals week & improve sleep"
              value={focusGoal}
              onChange={(e) => setFocusGoal(e.target.value)}
            />
            {aiMessage && (
              <ErrorMessage
                title="AI service status"
                message={aiMessage}
                onDismiss={() => setAiMessage('')}
              />
            )}
            <Button type="submit" loading={generatingAi} leftIcon={Sparkles}>
              Generate Personalized Plan
            </Button>
            <p className="text-[11px] text-slate-500">
              Note: AI suggestions are informational self-care prompts only—never a clinical diagnosis.
            </p>
          </form>
        </Card>

        {/* Manual Plan Creator */}
        <Card className="lg:col-span-6">
          <CardHeader
            title="Create Personal Action Plan"
            subtitle="Build your own checklist anytime"
          />
          <form onSubmit={handleCreateManual} className="space-y-3">
            <InputField
              id="manual-plan-title"
              label="Plan title"
              placeholder="e.g., Morning Reset Routine"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              required
            />
            <div className="space-y-1.5">
              <label htmlFor="manual-steps" className="block text-sm font-medium text-slate-700">
                Action steps (one per line)
              </label>
              <textarea
                id="manual-steps"
                rows={3}
                placeholder={'Take a 15-minute walk\nLimit caffeine after 3 PM'}
                value={manualStepsText}
                onChange={(e) => setManualStepsText(e.target.value)}
                className="w-full rounded-xl border border-lavender-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-lavender-300"
              />
            </div>
            <Button type="submit" variant="secondary" loading={creatingManual} leftIcon={Plus}>
              Save Personal Plan
            </Button>
          </form>
        </Card>
      </div>

      {error && <ErrorMessage message={error} onRetry={loadData} />}

      {/* Active Plans */}
      <Card>
        <CardHeader title="My Action Plans" subtitle="Check off steps as you complete them" />
        {loading ? (
          <SkeletonCard lines={4} />
        ) : plans.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No action plans yet"
            description="Create a personal checklist or generate suggestions with Gemini above."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {plans.map((plan) => {
              const completedCount = plan.steps.filter((s) => s.completed).length;
              return (
                <div
                  key={plan._id}
                  className="rounded-2xl border border-lavender-100 bg-surface-canvas/70 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">{plan.title}</h4>
                      <p className="text-xs text-slate-500">
                        {plan.focusArea} • {completedCount}/{plan.steps.length} completed
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {plan.aiGenerated && <Badge tone="lavender">AI</Badge>}
                      <Badge tone={plan.status === 'completed' ? 'emerald' : 'blue'}>
                        {plan.status}
                      </Badge>
                    </div>
                  </div>

                  {plan.guidanceNote && (
                    <p className="text-xs text-slate-600 bg-white rounded-xl p-2.5 border border-lavender-100">
                      {plan.guidanceNote}
                    </p>
                  )}

                  <div className="space-y-2">
                    {plan.steps.map((step) => (
                      <button
                        key={step._id}
                        type="button"
                        onClick={() => handleToggleStep(plan._id, step)}
                        className="w-full text-left flex items-start gap-2.5 p-2 rounded-xl hover:bg-white transition-colors"
                      >
                        {step.completed ? (
                          <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="h-4 w-4 text-lavender-500 shrink-0 mt-0.5" />
                        )}
                        <span
                          className={`text-xs sm:text-sm ${
                            step.completed ? 'line-through text-slate-400' : 'text-slate-700'
                          }`}
                        >
                          {step.text}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      aria-label={`Add step to ${plan.title}`}
                      placeholder="Add another step..."
                      value={newStepMap[plan._id] || ''}
                      onChange={(e) =>
                        setNewStepMap((prev) => ({ ...prev, [plan._id]: e.target.value }))
                      }
                      className="flex-1 rounded-xl border border-lavender-200 bg-white px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-lavender-300"
                    />
                    <Button size="sm" variant="outline" onClick={() => handleAddStep(plan._id)}>
                      Add
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Campus Support Resources */}
      <Card>
        <CardHeader
          title="Campus Support Resources"
          subtitle="Verified campus wellbeing channels"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-48">
                <SelectField
                  id="resource-category-select"
                  aria-label="Select concern category for AI resource matching"
                  value={resourceCategory}
                  onChange={(e) => setResourceCategory(e.target.value)}
                  options={CONCERN_CATEGORY_OPTIONS}
                />
              </div>
              <Button variant="outline" size="sm" leftIcon={Sparkles} onClick={handleLoadAiResources}>
                AI Match Resources
              </Button>
            </div>
          }
        />

        {aiRecommendations.length > 0 && (
          <div className="mb-4 rounded-2xl border border-lavender-200 bg-lavender-50/70 p-4 space-y-2">
            <p className="text-xs font-semibold text-lavender-800">Gemini Resource Suggestions</p>
            {aiRecommendations.map((rec) => (
              <div key={rec.resource.id} className="text-xs text-slate-700">
                <strong>{rec.resource.name}:</strong> {rec.whyHelpful}
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {resources.map((res) => (
            <div
              key={res.id}
              className="rounded-2xl border border-lavender-100 bg-white p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-softblue-600 shrink-0" />
                  {res.name}
                </span>
                <Badge tone="blue">{res.availability}</Badge>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{res.description}</p>
              <p className="text-xs font-medium text-lavender-700 pt-1">{res.accessMethod}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
