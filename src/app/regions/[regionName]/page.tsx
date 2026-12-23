import { RegionProfileView } from "@/features/network/NetworkViews";

export default async function RegionProfilePage({ params }: { params: Promise<{ regionName: string }> }) {
  const { regionName } = await params;
  return <RegionProfileView region={decodeURIComponent(regionName)} />;
}
