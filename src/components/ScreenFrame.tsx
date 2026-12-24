import { Suspense, type ReactNode } from "react";
import Skeleton from "./shared/Skeleton";

/**
 * The box one screen is drawn in. Screens are loaded when first opened, so it
 * shows a placeholder until the screen is ready.
 */
export default function ScreenFrame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-screen">
      <Suspense fallback={<Skeleton rows={6} label="Loading screen" />}>
        {children}
      </Suspense>
    </div>
  );
}
