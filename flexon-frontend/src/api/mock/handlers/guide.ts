/**
 * Production: IV-AI, the Tournament Builder Guide. The mock (and the live backend before its language model is
 * connected) answers from FLEXON's own reading of the format; the live API replaces the answer with the model's
 * when OPENROUTER_API_KEY is set (app/api/v1/rpc). Organiser only; reads and writes nothing.
 */
import { generalReply, ivAi, planReply } from '../../../copy/iv-ai';
import { analyzeFormat } from '../../../lib/guide/analyze';
import { planFromReading } from '../../../lib/guide/plan';

import type { Handlers } from './types';

export const guide: Handlers<'guide'> = {
  ask: (input) => {
    const last = input.messages[input.messages.length - 1]?.text ?? '';
    const attached = input.attachment?.text ?? '';
    const text = `${attached}\n${last}`.trim();
    const plan = analyzeFormat(text);
    const pdfOnly = input.attachment?.kind === 'pdf' && !attached.trim() && last.trim().length < 40;
    if (pdfOnly) return { text: ivAi.pdfOffline, source: 'offline', sport: null, plan: null };
    // A question with nothing of a format in it gets the starting points, not an empty plan.
    const isFormat = plan.sport !== null || plan.type !== null || plan.stage !== null || plan.formatId !== null || plan.target !== null || attached.length > 0;
    return { text: isFormat ? planReply(plan) : generalReply(), source: 'offline', sport: plan.sport, plan: isFormat ? planFromReading(plan) : null };
  },
};
