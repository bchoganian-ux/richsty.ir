import { profileMetadata, ProfilePage } from "@/components/account/account-pages";

export const metadata = profileMetadata;

export default function Page() {
  return <ProfilePage role="STYLIST" path="/stylist/profile" />;
}
