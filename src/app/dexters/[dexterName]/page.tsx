import { DexterProfileView } from "@/features/network/EntityViews";

export default async function DexterProfilePage({ params }: { params: Promise<{ dexterName: string }> }) {
  const { dexterName } = await params;
  return <DexterProfileView dexter={decodeURIComponent(dexterName)} />;
}
