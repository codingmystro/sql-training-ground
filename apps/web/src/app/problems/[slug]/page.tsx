import { Suspense } from "react";
import { ProblemWorkspace } from "@/components/workspace/ProblemWorkspace";

export default async function ProblemWorkspacePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense
      fallback={
        <div className="flex h-[calc(100vh-3.25rem)] items-center justify-center text-sm text-[var(--text-muted)]">
          Loading workspace...
        </div>
      }
    >
      <ProblemWorkspace slug={slug} />
    </Suspense>
  );
}
