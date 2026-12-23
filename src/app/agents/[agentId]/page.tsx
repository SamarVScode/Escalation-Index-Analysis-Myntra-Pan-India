import { AgentProfileView } from "@/features/agents/AgentPages";

export default async function AgentProfilePage({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  return <AgentProfileView agentId={decodeURIComponent(agentId)} />;
}
