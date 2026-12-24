import { useCallback, useState, type SetStateAction } from "react";

/** Changes one field; takes a value or a function of the old value, like a state setter. */
export type SetField<T> = <K extends keyof T>(key: K, next: SetStateAction<T[K]>) => void;

/** A group of related values held as one, with one setter for any of them. */
export function useFields<T extends object>(initial: () => T) {
  const [values, setValues] = useState(initial);

  const set = useCallback<SetField<T>>((key, next) => {
    setValues(current => {
      const value =
        typeof next === "function"
          ? (next as (old: T[typeof key]) => T[typeof key])(current[key])
          : next;

      return Object.is(value, current[key]) ? current : { ...current, [key]: value };
    });
  }, []);

  return [values, set, setValues] as const;
}
