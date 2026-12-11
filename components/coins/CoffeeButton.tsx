"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Coffee } from "lucide-react";
import CoffeeDialog from "./CoffeeDialog";

/** The "Coffee" button on posts and profiles (a friendlier name for tipping with GRID coins). */
export default function CoffeeButton({ creatorId, creatorName, targetType, targetId, signedIn, className, label = "Coffee" }: { creatorId: string; creatorName: string; targetType: "post" | "profile"; targetId: string; signedIn: boolean; className?: string; label?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <button type="button" onClick={() => (signedIn ? setOpen(true) : router.push(`/login?redirect=${encodeURIComponent(window.location.pathname)}`))} className={className} data-testid="coffee-button" title={`Buy ${creatorName.split(" ")[0]} a coffee`}>
        <Coffee className="w-4 h-4" aria-hidden="true" /> {label}
      </button>
      <CoffeeDialog open={open} onClose={() => setOpen(false)} creatorId={creatorId} creatorName={creatorName} targetType={targetType} targetId={targetId} />
    </>
  );
}
