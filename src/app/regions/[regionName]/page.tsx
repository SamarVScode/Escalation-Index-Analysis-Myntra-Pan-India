import { RegionView } from "@/features/regions/RegionView";

export default async function RegionDetailPage({ params }: { params: Promise<{ regionName: string }> }) {
  const { regionName } = await params;
  return <RegionView initialRegion={decodeURIComponent(regionName)} />;
}
