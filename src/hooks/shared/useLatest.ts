import { useLayoutEffect, useRef } from "react";

/**
 * The newest value, for code that waits (for example on an "Are you sure?" box).
 * The data can change while it waits, mostly through cloud sync, so read
 * `.current` again after the answer.
 */
export function useLatest<T>(value: T): { readonly current: T } {
  const latest = useRef(value);

  useLayoutEffect(() => {
    latest.current = value;
  });

  return latest;
}
