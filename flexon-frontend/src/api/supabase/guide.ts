import type { GuideApi } from '../client';

import { NotImplemented } from './not-implemented';

/** Production: IV-AI, the Tournament Builder Guide. */
export const guide = {
  /**
   * Next.js API `/api/v1/rpc` (`guide.ask`): the engine's offline reply, replaced by the language model's through
   * OpenRouter when `OPENROUTER_API_KEY` is set. Access: organiser role. Realtime: none.
   */
  ask: () => {
    throw new NotImplemented('guide.ask');
  },
} satisfies GuideApi;
