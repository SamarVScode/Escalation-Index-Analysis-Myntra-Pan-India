import { ALProfileView } from "@/features/network/NetworkViews";

export default async function ALProfilePage({ params }: { params: Promise<{ alName: string }> }) {
  const { alName } = await params;
  return <ALProfileView al={decodeURIComponent(alName)} />;
}
