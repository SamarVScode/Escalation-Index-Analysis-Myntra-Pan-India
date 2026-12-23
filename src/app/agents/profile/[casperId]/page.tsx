import { redirect } from "next/navigation";

export default async function AgentProfileRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ casperId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { casperId } = await params;
  const sp = await searchParams;
  const qs = new URLSearchParams();
  if (typeof sp.name === "string") qs.set("name", sp.name);
  if (typeof sp.dc === "string") qs.set("dc", sp.dc);
  const query = qs.toString();
  redirect(`/agents/${casperId}${query ? `?${query}` : ""}`);
}
