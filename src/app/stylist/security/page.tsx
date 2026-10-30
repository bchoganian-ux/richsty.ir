import { securityMetadata, SecurityPage } from "@/components/account/account-pages";

export const metadata = securityMetadata;

export default function Page() {
  return <SecurityPage role="STYLIST" path="/stylist/security" />;
}
