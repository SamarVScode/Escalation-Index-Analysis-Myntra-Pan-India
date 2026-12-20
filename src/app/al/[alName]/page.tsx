import { ALView } from "@/features/al/ALView";

export default async function ALDetailPage({ params }: { params: Promise<{ alName: string }> }) {
  const { alName } = await params;
  return <ALView initialAL={decodeURIComponent(alName)} />;
}
