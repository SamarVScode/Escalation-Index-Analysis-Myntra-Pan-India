import { redirect } from "next/navigation";

export default async function HubProfileRedirectPage({ params }: { params: Promise<{ dexterName: string }> }) {
  const { dexterName } = await params;
  redirect(`/dexters/${dexterName}`);
}
