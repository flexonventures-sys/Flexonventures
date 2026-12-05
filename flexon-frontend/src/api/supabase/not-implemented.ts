import { type Result, err } from '../../contract';

/**
 * What every method of the Supabase adapter throws until the backend engineer writes it. `method` is the
 * client method, for example `tournaments.list`.
 */
export class NotImplemented extends Error {
  readonly code = 'not_implemented';

  constructor(readonly method: string) {
    super(`${method} is not implemented in the Supabase adapter yet`);
    this.name = 'NotImplemented';
  }

  /** The same failure as the typed error every caller of the client gets. */
  toResult(): Result<never> {
    return err('not_implemented', this.message, undefined, { method: this.method });
  }
}

const isNotImplemented = (error: unknown): error is NotImplemented => error instanceof Error && error.name === 'NotImplemented';

type Method = (input: never) => Promise<Result<unknown>>;

/**
 * The adapter's edge. A method that throws `NotImplemented` resolves to `{ ok: false, error }` with the code
 * `not_implemented` instead, because the client's promise is that no method throws for a failure it can
 * name: a view shows its error state and never crashes. Anything else that is thrown is a bug and passes through.
 */
export function resolving<N extends Record<keyof N, Method>>(namespace: N): N {
  const wrap =
    (method: Method): Method =>
    async (input) => {
      try {
        return await method(input);
      } catch (error) {
        if (isNotImplemented(error)) return error.toResult();
        throw error;
      }
    };
  const entries = Object.entries<Method>(namespace).map(([name, method]) => [name, wrap(method)]);
  return Object.fromEntries(entries) as N;
}
