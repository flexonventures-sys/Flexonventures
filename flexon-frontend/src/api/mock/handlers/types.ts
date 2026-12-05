import type { z } from 'zod';

import type { ApiNamespace, ApiSpec, MethodSpec } from '../../client';
import type { Ctx } from '../ctx';

/**
 * A handler takes the parsed input and answers with what the output schema takes in: the adapter's edge
 * parses it, which brands the ids, fills defaults and drops every key the contract does not have (D-C12).
 */
export type Handler<S> = S extends MethodSpec<infer I, infer O> ? (input: z.output<I>, ctx: Ctx) => z.input<O> : never;
export type Handlers<N extends ApiNamespace> = { [K in keyof ApiSpec[N]]: Handler<ApiSpec[N][K]> };
