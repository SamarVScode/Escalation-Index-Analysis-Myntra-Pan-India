import { CLProfileView } from "@/features/network/NetworkViews";

export default async function CLProfilePage({ params }: { params: Promise<{ clName: string }> }) {
  const { clName } = await params;
  return <CLProfileView cl={decodeURIComponent(clName)} />;
}
