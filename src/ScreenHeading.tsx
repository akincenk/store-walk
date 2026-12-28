import { useEffect, useRef, type ReactNode } from "react";

/** Changing screens removes the focused button, so focus would restart at the top of the document without a word to a screen reader. */
export function ScreenHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) ref.current?.focus();
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1}>
      {children}
    </h1>
  );
}
