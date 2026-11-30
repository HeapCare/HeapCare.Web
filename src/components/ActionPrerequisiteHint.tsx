import type { ReactNode } from "react";

interface ActionPrerequisiteHintProps {
  id: string;
  children: ReactNode;
}

/**
 * Explains the next permitted step when a primary action is disabled by
 * missing workflow context. Keep the hint adjacent to, and referenced by,
 * the disabled action so mouse and assistive-technology users get the same
 * prerequisite information.
 */
export function ActionPrerequisiteHint({ id, children }: ActionPrerequisiteHintProps) {
  return (
    <p id={id} className="action-prerequisite-hint" role="note">
      {children}
    </p>
  );
}
