import { SourceDCView } from "@/features/source-dc/SourceDCView";

export default async function SourceDCDetailPage({ params }: { params: Promise<{ dcName: string }> }) {
  const { dcName } = await params;
  return <SourceDCView initialSourceDC={decodeURIComponent(dcName)} />;
}
