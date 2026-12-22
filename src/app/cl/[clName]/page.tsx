import { ALView } from "@/features/al/ALView";

export default async function CLDetailPage({ params }: { params: Promise<{ clName: string }> }) {
  const { clName } = await params;
  return <ALView lockedScope="cl" initialAL={decodeURIComponent(clName)} />;
}
