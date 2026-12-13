import { BodyProfile, BriefingLength, FoodItemEstimate, ScreenContextPayload } from '../types';

export async function generateBriefingApi(params: {
  topics: string[];
  length: BriefingLength;
  customUrls?: string[];
  customText?: string;
  mode?: 'generate' | 'explain_simply' | 'go_deeper';
  articleContent?: string;
  today?: string;
}) {
  const res = await fetch('/api/gemini/briefing', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to generate briefing.');
  return data;
}

export async function analyzeFoodPhotoApi(params: {
  imageBase64: string;
  mimeType: string;
  extraContext?: string;
}): Promise<{
  items: FoodItemEstimate[];
  total: { calories: number; protein_g: number; carbs_g: number; fat_g: number };
  follow_up_question?: string | null;
  notes: string;
}> {
  const res = await fetch('/api/gemini/food-photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to analyze food photo.');
  return data;
}

export async function parseFoodTextApi(params: {
  text?: string;
  mode?: 'log' | 'restaurant' | 'suggest';
  profileSummary?: string;
  remaining?: { calories: number; proteinG: number };
}) {
  const res = await fetch('/api/gemini/food-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to process food request.');
  return data;
}

export async function lookupBarcodeApi(code: string) {
  const res = await fetch(`/api/barcode/${encodeURIComponent(code.trim())}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Product not found.');
  return data;
}

export async function generateWorkoutPlanApi(params: {
  profile: Partial<BodyProfile>;
  performanceSummary: string;
  weekNumber: number;
  isDeload?: boolean;
}) {
  const res = await fetch('/api/gemini/workout-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to generate workout plan.');
  return data;
}

export async function getBodyEstimateNoteApi(imageBase64: string, mimeType = 'image/jpeg'): Promise<string> {
  const res = await fetch('/api/gemini/body-estimate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not process baseline note.');
  return data.note;
}

export interface StreamChatCallbacks {
  onChunk: (text: string) => void;
  onToolCall: (call: { id: string; name: string; args: Record<string, unknown> }) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

export async function streamDigiChatApi(
  payload: {
    messages: Array<{ role: 'user' | 'model'; content: string }>;
    screenContext: ScreenContextPayload;
    profile: Partial<BodyProfile> | null;
    memory: Array<{ key: string; value: string }>;
    dailySummary: Record<string, unknown>;
    today: string;
    timezone: string;
    imageBase64?: string;
    imageMimeType?: string;
  },
  callbacks: StreamChatCallbacks
) {
  const res = await fetch('/api/gemini/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok || !res.body) {
    const errText = await res.text();
    callbacks.onError(errText || 'Failed to connect to Digi.');
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() || '';

    for (const evt of events) {
      const lines = evt.split('\n');
      let eventType = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event: ')) eventType = line.slice(7).trim();
        else if (line.startsWith('data: ')) dataStr += line.slice(6);
      }
      if (!dataStr) continue;
      try {
        const parsed = JSON.parse(dataStr);
        if (eventType === 'chunk' && parsed.text) {
          callbacks.onChunk(parsed.text);
        } else if (eventType === 'tool_call') {
          callbacks.onToolCall(parsed);
        } else if (eventType === 'error') {
          callbacks.onError(parsed.error || 'Something went wrong.');
          return;
        } else if (eventType === 'done') {
          callbacks.onDone();
          return;
        }
      } catch {
        // ignore partial JSON frames
      }
    }
  }
  callbacks.onDone();
}
