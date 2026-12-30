import { invoke } from '@tauri-apps/api/core';
import type { RouterAgentResponse } from '../core/types';

// Foreground skill planning and desktop actions share the same exhaustion
// signal as chat. Never race an active cloud planner against a local planner.
export async function askRouterJson(
  systemPrompt: string, prompt: string, apiKey: string, preferred: string,
  localModel: () => string | null
): Promise<string> {
  const messages = [{ role: 'user', content: prompt }];
  try {
    const result = await invoke<RouterAgentResponse>('ask_9router_agent', {
      preferred: preferred || null, apiKey: apiKey || null, systemPrompt, messages,
      jsonMode: true, streamTokens: false, thinkingBudget: 0, maxOutputTokens: 2048,
    });
    return result.reply;
  } catch (error) {
    if (!/^(?:Error: )?\[ROUTER_EXHAUSTED:\d+\]/.test(String(error))) throw error;
    const model = localModel();
    if (!model) throw error;
    return invoke<string>('ask_ollama', {
      model, messages: [{ role: 'system', content: systemPrompt }, ...messages],
    });
  }
}
