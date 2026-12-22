import { AgentProfileView } from "@/components/overlays/AgentDrawer";

export default async function AgentProfilePage({ params }: { params: Promise<{ casperId: string }> }) {
  const { casperId } = await params;
  return <AgentProfileView casperFhrId={decodeURIComponent(casperId)} />;
}
