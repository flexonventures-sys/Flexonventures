/**
 * Form errors of the organiser sheets: set on submit, cleared the moment the field they are about changes,
 * so an error never stays under a value that was fixed (design critique, stale errors).
 */
import { useCallback, useState } from 'react';

export function useFormErrors<K extends string>() {
  const [errors, setErrors] = useState<Partial<Record<K, string>>>({});
  const clear = useCallback((...keys: K[]) => {
    setErrors((e) => {
      if (!keys.some((k) => e[k] !== undefined)) return e;
      const next = { ...e };
      for (const k of keys) delete next[k];
      return next;
    });
  }, []);
  return [errors, setErrors, clear] as const;
}
