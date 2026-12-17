import type { Metadata } from "next";
import UpgradeClient from "./UpgradeClient";
import { ProPlanJsonLd, BreadcrumbJsonLd } from "@/app/components/JsonLdSchema";

export const metadata: Metadata = {
  title: "PartyTab Pro — Receipt Scanning & Payment Reminders",
  description: "Compare PartyTab plans. Free bill splitting for everyone, or upgrade to Pro for AI receipt scanning, item-level claiming, and automated payment reminders.",
  openGraph: {
    title: "Upgrade to PartyTab Pro | Receipt Scanning & Payment Reminders",
    description: "Compare PartyTab plans. Free bill splitting for everyone, or upgrade to Pro for AI receipt scanning, item-level claiming, and automated payment reminders.",
    url: "https://partytab.app/upgrade",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Upgrade to PartyTab Pro | Receipt Scanning & Payment Reminders",
    description: "Compare PartyTab plans. Free bill splitting for everyone, or upgrade to Pro for AI receipt scanning, item-level claiming, and automated payment reminders.",
  },
  alternates: {
    canonical: "https://partytab.app/upgrade",
  },
};

export default function UpgradePage() {
  return (
    <>
      <ProPlanJsonLd />
      <BreadcrumbJsonLd
        items={[
          { name: "Home", url: "https://partytab.app" },
          { name: "Upgrade to Pro", url: "https://partytab.app/upgrade" },
        ]}
      />
      <UpgradeClient />
    </>
  );
}
