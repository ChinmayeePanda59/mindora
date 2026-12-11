import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env.js';
import { getCampusResources } from './campusResources.js';

export const AI_DISCLAIMER =
  'AI-generated wellbeing guidance is informational only. It does not provide a medical or mental health diagnosis and does not make clinical or emergency decisions.';

const SAFETY_SYSTEM_INSTRUCTION = `You are MINDORA's supportive campus wellbeing assistant.
Strict boundaries:
1. NEVER diagnose, label, or speculate about medical or psychiatric conditions or disorders.
2. NEVER classify someone as clinically depressed or mentally ill, and NEVER prescribe medication.
3. NEVER make clinical or emergency triage decisions.
4. Keep tone calm, respectful, non-judgmental, practical, and student-centered.
5. Always encourage human connection (faculty mentor, campus counsellor, or trusted support) when stress is high.
6. Output ONLY valid JSON matching the requested schema.`;

export function isGeminiConfigured() {
  return Boolean(env.geminiApiKey && env.geminiApiKey.trim().length > 0);
}

export function validateGeminiConfig() {
  if (!isGeminiConfigured()) {
    console.warn(
      '[MINDORA AI] GEMINI_API_KEY is not configured in server/.env. AI endpoints will return 503 AI_UNAVAILABLE without faking responses.'
    );
    return { configured: false, model: env.geminiModel };
  }
  console.log(`[MINDORA AI] Gemini integration configured (model: ${env.geminiModel}).`);
  return { configured: true, model: env.geminiModel };
}

function getClient(injectedClient) {
  if (injectedClient) return injectedClient;
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({ apiKey: env.geminiApiKey });
}

function sanitizeErrorMessage(error) {
  const raw = String(error?.message || 'Unknown Gemini error');
  // Ensure an accidental key string never appears in logs or API responses
  if (env.geminiApiKey && raw.includes(env.geminiApiKey)) {
    return raw.replaceAll(env.geminiApiKey, '[REDACTED]');
  }
  return raw;
}

function isNonRetryableError(error) {
  const status = error?.status || error?.statusCode;
  if ([400, 401, 403, 404].includes(status)) return true;
  const msg = String(error?.message || '').toLowerCase();
  return (
    msg.includes('api_key') ||
    msg.includes('api key') ||
    msg.includes('permission') ||
    msg.includes('unauthorized') ||
    msg.includes('invalid argument')
  );
}

async function callGeminiWithRetry(
  client,
  { primaryModel, contents, config },
  { maxRetries = 1, delayMs = 600 } = {}
) {
  const fallbackModels =
    primaryModel === env.geminiModel
      ? [...new Set([primaryModel, 'gemini-2.5-flash-lite', 'gemini-flash-latest'])]
      : [primaryModel];

  let lastError;
  for (const candidateModel of fallbackModels) {
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const response = await client.models.generateContent({
          model: candidateModel,
          contents,
          config,
        });
        return { response, modelUsed: candidateModel };
      } catch (error) {
        lastError = error;
        if (isNonRetryableError(error)) {
          throw error;
        }
        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }
  }
  throw lastError;
}

function parseJsonSafely(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty response from Gemini model.');
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Generates non-diagnostic, actionable self-care steps & campus resource suggestions
 * grounded in a student's recent check-ins and rule-based early warning context.
 * Supports 'general' and 'academic_stress' (study planning, time management, break cadence) modes.
 */
export async function generateActionPlanSuggestions(
  { recentCheckIns = [], earlyWarning = null, focusGoal = '', mode = 'general' },
  { client: injectedClient, model = env.geminiModel } = {}
) {
  const resources = getCampusResources();
  const client = getClient(injectedClient);
  if (!client) {
    return {
      available: false,
      status: 'unavailable',
      reason: 'GEMINI_API_KEY is not configured on the backend.',
      data: null,
      disclaimer: AI_DISCLAIMER,
    };
  }

  const sanitizedCheckIns = recentCheckIns.slice(0, 10).map((c) => ({
    date: c.checkInDate,
    moodScore: c.moodScore,
    stressScore: c.stressScore,
    sleepHours: c.sleepHours ?? null,
    concernCategory: c.concernCategory || 'none',
    tags: Array.isArray(c.tags) ? c.tags.slice(0, 5) : [],
  }));

  const normalizedMode = mode === 'academic_stress' ? 'academic_stress' : 'general';
  const promptPayload = {
    mode: normalizedMode,
    focusGoal: String(focusGoal || '').slice(0, 200),
    recentCheckIns: sanitizedCheckIns,
    earlyWarningSignals: (earlyWarning?.alerts || []).map((a) => ({
      ruleId: a.ruleId,
      severity: a.severity,
      explanation: a.explanation,
    })),
    availableCampusResources: resources.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
    })),
  };

  const taskInstruction =
    normalizedMode === 'academic_stress'
      ? 'Focus specifically on practical academic stress support: study planning, realistic time-blocking, restorative break cadence, and self-care habits alongside campus mentoring/counselling options.'
      : 'Suggest a gentle, practical personal action plan with 3 to 5 realistic daily steps and up to 2 relevant campus resource IDs from the provided list.';

  try {
    const { response, modelUsed } = await callGeminiWithRetry(client, {
      primaryModel: model,
      contents: `Based on these recent student wellbeing check-ins and non-diagnostic signals, ${taskInstruction}\n\nInput:\n${JSON.stringify(promptPayload)}`,
      config: {
        systemInstruction: SAFETY_SYSTEM_INSTRUCTION,
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            focusArea: { type: Type.STRING },
            guidanceNote: { type: Type.STRING },
            steps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            recommendedResourceIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['title', 'focusArea', 'guidanceNote', 'steps', 'recommendedResourceIds'],
        },
      },
    });

    const parsed = parseJsonSafely(response.text);
    const steps = Array.isArray(parsed.steps)
      ? parsed.steps
          .map((s) => String(s).trim())
          .filter(Boolean)
          .slice(0, 6)
      : [];

    if (steps.length === 0) {
      throw new Error('Gemini returned no actionable steps.');
    }

    const validResourceIds = new Set(resources.map((r) => r.id));
    const recommendedResources = (Array.isArray(parsed.recommendedResourceIds)
      ? parsed.recommendedResourceIds
      : []
    )
      .filter((id) => validResourceIds.has(id))
      .map((id) => resources.find((r) => r.id === id));

    return {
      available: true,
      status: 'generated',
      model: modelUsed,
      data: {
        title: String(parsed.title || 'Personal Wellbeing Action Plan').slice(0, 140),
        focusArea: String(
          parsed.focusArea ||
            (normalizedMode === 'academic_stress' ? 'Academic Study Pacing' : 'Daily Balance')
        ).slice(0, 100),
        guidanceNote: String(parsed.guidanceNote || '').slice(0, 1000),
        steps,
        recommendedResources,
      },
      disclaimer: AI_DISCLAIMER,
    };
  } catch (error) {
    return {
      available: false,
      status: 'unavailable',
      reason: `Gemini request failed: ${sanitizeErrorMessage(error)}`,
      data: null,
      disclaimer: AI_DISCLAIMER,
    };
  }
}

/**
 * Generates a supportive, non-diagnostic AI weekly wellbeing reflection from recent check-ins.
 * Private reflectionNote text is excluded.
 */
export async function generateWeeklyReflection(
  { recentCheckIns = [], trends = null, earlyWarning = null },
  { client: injectedClient, model = env.geminiModel } = {}
) {
  const client = getClient(injectedClient);
  if (!client) {
    return {
      available: false,
      status: 'unavailable',
      reason: 'GEMINI_API_KEY is not configured on the backend.',
      data: null,
      disclaimer: AI_DISCLAIMER,
    };
  }

  if (!recentCheckIns || recentCheckIns.length === 0) {
    return {
      available: true,
      status: 'insufficient_data',
      reason: 'Log at least one check-in to generate a weekly wellbeing reflection.',
      data: null,
      disclaimer: AI_DISCLAIMER,
    };
  }

  const sanitized = recentCheckIns.slice(0, 14).map((c) => ({
    date: c.checkInDate,
    moodScore: c.moodScore,
    stressScore: c.stressScore,
    sleepHours: c.sleepHours ?? null,
    energyLevel: c.energyLevel ?? null,
    concernCategory: c.concernCategory || 'none',
  }));

  const payload = {
    checkIns: sanitized,
    averages: trends?.averages || null,
    trendDirection: trends?.recentVsPrevious?.trendDirection || 'insufficient_data',
    earlyWarningStatus: earlyWarning?.status || 'steady',
  };

  try {
    const { response, modelUsed } = await callGeminiWithRetry(client, {
      primaryModel: model,
      contents: `Write a supportive, non-judgmental weekly wellbeing reflection for a university student based solely on these self-reported numeric check-ins. Highlight positive progress, note possible areas of strain without diagnosing or labeling, and suggest 2-3 gentle practical next steps.\n\nInput:\n${JSON.stringify(payload)}`,
      config: {
        systemInstruction: SAFETY_SYSTEM_INSTRUCTION,
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            positiveHighlights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            areasToWatch: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            encouragement: { type: Type.STRING },
          },
          required: ['summary', 'positiveHighlights', 'areasToWatch', 'encouragement'],
        },
      },
    });

    const parsed = parseJsonSafely(response.text);
    const summary = String(parsed.summary || '').trim();
    if (!summary) {
      throw new Error('Gemini returned an empty reflection summary.');
    }

    return {
      available: true,
      status: 'generated',
      model: modelUsed,
      generatedAt: new Date().toISOString(),
      data: {
        summary: summary.slice(0, 1200),
        positiveHighlights: Array.isArray(parsed.positiveHighlights)
          ? parsed.positiveHighlights.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
          : [],
        areasToWatch: Array.isArray(parsed.areasToWatch)
          ? parsed.areasToWatch.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
          : [],
        encouragement: String(parsed.encouragement || '').trim().slice(0, 500),
      },
      disclaimer: AI_DISCLAIMER,
    };
  } catch (error) {
    return {
      available: false,
      status: 'unavailable',
      reason: `Gemini weekly reflection failed: ${sanitizeErrorMessage(error)}`,
      data: null,
      disclaimer: AI_DISCLAIMER,
    };
  }
}

/**
 * Generates a concise, non-diagnostic summary of a student's concern for assigned staff
 * ONLY when the student has explicitly consented (consentGranted === true).
 */
export async function generateConcernSummary(
  { supportCase, recentCheckIns = [], consentGranted = false },
  { client: injectedClient, model = env.geminiModel } = {}
) {
  const resources = getCampusResources();
  if (!consentGranted) {
    return {
      available: isGeminiConfigured(),
      status: 'not_requested',
      reason: 'Student has not consented to AI summary sharing.',
      data: null,
      disclaimer: AI_DISCLAIMER,
    };
  }

  const client = getClient(injectedClient);
  if (!client) {
    return {
      available: false,
      status: 'unavailable',
      reason: 'GEMINI_API_KEY is not configured on the backend.',
      data: null,
      disclaimer: AI_DISCLAIMER,
    };
  }

  const checkInMetrics = supportCase?.shareRecentCheckIns
    ? recentCheckIns.slice(0, 7).map((c) => ({
        date: c.checkInDate,
        moodScore: c.moodScore,
        stressScore: c.stressScore,
        concernCategory: c.concernCategory || 'none',
      }))
    : [];

  const promptInput = {
    category: supportCase.category,
    urgency: supportCase.urgency,
    title: supportCase.title,
    description: String(supportCase.description || '').slice(0, 2500),
    consentedCheckInMetrics: checkInMetrics,
    availableCampusResources: resources.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
    })),
  };

  try {
    const { response, modelUsed } = await callGeminiWithRetry(client, {
      primaryModel: model,
      contents: `Summarize this student support request concisely for an assigned campus mentor or counsellor. Do not diagnose or make clinical decisions. Include key themes, one supportive conversation starter, and up to 2 relevant campus resource IDs.\n\nInput:\n${JSON.stringify(promptInput)}`,
      config: {
        systemInstruction: SAFETY_SYSTEM_INSTRUCTION,
        temperature: 0.3,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summaryText: { type: Type.STRING },
            keyThemes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            suggestedFirstStep: { type: Type.STRING },
            recommendedResourceIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['summaryText', 'keyThemes', 'suggestedFirstStep', 'recommendedResourceIds'],
        },
      },
    });

    const parsed = parseJsonSafely(response.text);
    const validResourceIds = new Set(resources.map((r) => r.id));
    const recommendedResources = (Array.isArray(parsed.recommendedResourceIds)
      ? parsed.recommendedResourceIds
      : []
    )
      .filter((id) => validResourceIds.has(id))
      .map((id) => resources.find((r) => r.id === id));

    return {
      available: true,
      status: 'generated',
      model: modelUsed,
      generatedAt: new Date(),
      data: {
        summaryText: String(parsed.summaryText || '').slice(0, 1200),
        keyThemes: Array.isArray(parsed.keyThemes)
          ? parsed.keyThemes.map((t) => String(t).trim()).filter(Boolean).slice(0, 5)
          : [],
        suggestedFirstStep: String(parsed.suggestedFirstStep || '').slice(0, 500),
        recommendedResources,
      },
      disclaimer: AI_DISCLAIMER,
    };
  } catch (error) {
    return {
      available: false,
      status: 'unavailable',
      reason: `Gemini summary unavailable: ${sanitizeErrorMessage(error)}`,
      data: null,
      disclaimer: AI_DISCLAIMER,
    };
  }
}

/**
 * Suggests relevant campus resources using Gemini when configured, while keeping the
 * verified campus directory transparent.
 */
export async function suggestCampusResources(
  { category = 'general', concernContext = '' },
  { client: injectedClient, model = env.geminiModel } = {}
) {
  const resources = getCampusResources();
  const client = getClient(injectedClient);
  if (!client) {
    return {
      available: false,
      status: 'unavailable',
      reason: 'GEMINI_API_KEY is not configured on the backend.',
      directory: resources,
      aiRecommendations: [],
      disclaimer: AI_DISCLAIMER,
    };
  }

  try {
    const { response, modelUsed } = await callGeminiWithRetry(client, {
      primaryModel: model,
      contents: `Select the most relevant campus resources from the directory for this student concern category ("${category}") and context ("${String(concernContext).slice(0, 400)}"). Explain briefly why each resource fits without diagnosing.\n\nDirectory:\n${JSON.stringify(resources)}`,
      config: {
        systemInstruction: SAFETY_SYSTEM_INSTRUCTION,
        temperature: 0.3,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  resourceId: { type: Type.STRING },
                  whyHelpful: { type: Type.STRING },
                },
                required: ['resourceId', 'whyHelpful'],
              },
            },
          },
          required: ['recommendations'],
        },
      },
    });

    const parsed = parseJsonSafely(response.text);
    const byId = new Map(resources.map((r) => [r.id, r]));
    const aiRecommendations = (Array.isArray(parsed.recommendations) ? parsed.recommendations : [])
      .filter((item) => byId.has(item.resourceId))
      .slice(0, 3)
      .map((item) => ({
        resource: byId.get(item.resourceId),
        whyHelpful: String(item.whyHelpful || '').slice(0, 300),
      }));

    return {
      available: true,
      status: 'generated',
      model: modelUsed,
      directory: resources,
      aiRecommendations,
      disclaimer: AI_DISCLAIMER,
    };
  } catch (error) {
    return {
      available: false,
      status: 'unavailable',
      reason: `Gemini resource suggestion failed: ${sanitizeErrorMessage(error)}`,
      directory: resources,
      aiRecommendations: [],
      disclaimer: AI_DISCLAIMER,
    };
  }
}
