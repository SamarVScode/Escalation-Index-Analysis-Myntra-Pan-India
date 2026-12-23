import { SourceDCProfileView } from "@/features/network/EntityViews";

export default async function SourceDCProfilePage({ params }: { params: Promise<{ dcName: string }> }) {
  const { dcName } = await params;
  return <SourceDCProfileView sourceDc={decodeURIComponent(dcName)} />;
}
