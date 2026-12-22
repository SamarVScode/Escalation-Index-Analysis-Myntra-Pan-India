import { AuditView } from "@/features/audit/AuditView";

export default function BacklogPage() {
  return <AuditView initialTab="backlog" lockTab />;
}
