type ClassValue = string | false | null | undefined;

/** Join class names, skipping falsy values. */
export function cx(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ');
}

/** Visually hidden, still read by screen readers (a fuller spoken label beside a short visible one). */
export const srOnly = 'absolute h-px w-px overflow-hidden opacity-0';
