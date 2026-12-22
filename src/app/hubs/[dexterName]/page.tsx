import { HubProfileView } from "@/components/overlays/HubDrawer";

export default async function HubProfilePage({ params }: { params: Promise<{ dexterName: string }> }) {
  const { dexterName } = await params;
  return <HubProfileView dexter={decodeURIComponent(dexterName)} />;
}
