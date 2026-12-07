"use client";

import Image from "next/image";
import { useState } from "react";

import { BANK_DIRECTORY } from "@/lib/demo-bank";

const WORDMARK_BANKS = new Set([
  "axis", "bandhan-bank-ltd", "csb-bank-limited", "city-union-bank-ltd", "dcb-bank-ltd",
  "federal", "hdfc", "icici", "indusind", "idfc", "jammu-and-kashmir-bank-ltd", "karnataka-bank-ltd", "kotak",
  "tamilnad-mercantile-bank-ltd", "idbi-bank-limited", "krishna-bhima-samruddhi-lab-ltd", "esaf-small-finance-bank-ltd",
  "utkarsh-small-finance-bank-ltd", "jana-small-finance-bank-ltd", "shivalik-small-finance-bank-ltd",
  "india-post-payments-bank-ltd", "fino-payments-bank-ltd", "paytm-payments-bank-ltd", "canara", "indian",
  "indian-overseas-bank", "punjab-and-sind-bank", "pnb", "union", "bihar-gramin-bank", "chhattisgarh-gramin-bank",
  "gujarat-gramin-bank", "jharkhand-gramin-bank", "jammu-and-kashmir-grameen-bank", "kerala-grameena-bank",
  "madhya-pradesh-gramin-bank", "manipur-rural-bank", "meghalaya-rural-bank", "mizoram-rural-bank",
  "puducherry-grama-bank", "rajasthan-gramin-bank", "tamil-nadu-grama-bank", "telangana-grameena-bank",
  "uttar-pradesh-gramin-bank", "uttarakhand-gramin-bank", "ab-bank-ltd", "australia-and-new-zealand-banking-group-ltd",
  "bank-of-america", "bank-of-china-limited", "bank-of-nova-scotia", "bnp-paribas",
  "credit-agricole-corporate-and-investment-bank", "dbs-bank-india-limited", "standard-chartered-bank",
  "airtel-payments-bank-ltd", "nsdl-payments-bank-limited", "citibank-n-a",
  "rbl-bank-ltd", "south-indian-bank-ltd", "sbi", "boi", "west-bengal-gramin-bank",
  "deutsche-bank-a-g", "first-abu-dhabi-bank-pjsc", "yes", "kookmin-bank", "nong-hyup-bank", "qatar-national-bank-q-p-s-c", "societe-generale", "industrial-and-commercial-bank-of-china", "keb-hana-bank", "doha-bank-q-p-s-c", "unity-small-finance-bank-ltd", "andhra-pradesh-grameena-bank", "natwest-markets-plc", "shinhan-bank", "sumitomo-mitsui-banking-corporation", "industrial-bank-of-korea",
]);
const WHITE_MARK_BANKS = new Set([
  "axis", "canara", "karur-vysya-bank-ltd", "bank-of-maharashtra", "indian-overseas-bank",
  "punjab-and-sind-bank", "uttarakhand-gramin-bank", "suryoday-small-finance-bank-ltd",
  "utkarsh-small-finance-bank-ltd", "bank-of-bahrain-and-kuwait-b-s-c", "emirates-nbd-bank-p-j-s-c",
  "deutsche-bank-a-g", "first-abu-dhabi-bank-pjsc", "kookmin-bank", "qatar-national-bank-q-p-s-c", "societe-generale", "industrial-and-commercial-bank-of-china", "keb-hana-bank",
]);

export default function BankLogo({ bankId, bankName, variant = "mark" }: { bankId: string; bankName: string; variant?: "mark" | "card" }) {
  const [failedLogoPath, setFailedLogoPath] = useState<string | null>(null);
  const bank = BANK_DIRECTORY.find((entry) => entry.id === bankId);
  const bankWithCardLogo = bank as (typeof BANK_DIRECTORY)[number] & { logoCardPath?: string } | undefined;
  const logoPath = variant === "card" ? bankWithCardLogo?.logoCardPath ?? bankWithCardLogo?.logoPath : bankWithCardLogo?.logoPath;
  const isWordmark = WORDMARK_BANKS.has(bankId);
  const minimumRasterWidth = variant === "card" && isWordmark ? 300 : 96;
  const minimumRasterHeight = variant === "card" && isWordmark ? 84 : 48;

  if (!bank || !logoPath || failedLogoPath === logoPath) {
    const initials = bankName.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
    return <span className="bank-logo-fallback" aria-hidden="true">{initials}</span>;
  }

  return (
    <Image
      src={logoPath}
      alt=""
      aria-hidden="true"
      width={variant === "card" && WORDMARK_BANKS.has(bankId) ? 150 : 64}
      height={variant === "card" && WORDMARK_BANKS.has(bankId) ? 42 : 64}
      className="bank-logo-image"
      data-wordmark={WORDMARK_BANKS.has(bankId) ? "true" : undefined}
      data-white-mark={WHITE_MARK_BANKS.has(bankId) ? "true" : undefined}
      data-bank-id={bankId}
      onError={() => setFailedLogoPath(logoPath)}
      onLoad={(event) => {
        if (logoPath.toLowerCase().endsWith(".svg")) return;
        const { naturalWidth, naturalHeight } = event.currentTarget;
        if (naturalWidth < minimumRasterWidth || naturalHeight < minimumRasterHeight) setFailedLogoPath(logoPath);
      }}
      unoptimized
    />
  );
}
