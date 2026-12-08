import { ProblemWorkspace } from "@/components/workspace/ProblemWorkspace";

export default async function ProblemWorkspacePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ProblemWorkspace slug={slug} />;
}
