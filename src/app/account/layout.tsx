import { AccountChrome } from "@/components/account/account-chrome";
import { ToastProvider } from "@/components/providers/toast-provider";
import { requireProfile } from "@/lib/auth";

export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireProfile();

  return (
    <ToastProvider profile={profile}>
      <AccountChrome profile={profile}>{children}</AccountChrome>
    </ToastProvider>
  );
}
