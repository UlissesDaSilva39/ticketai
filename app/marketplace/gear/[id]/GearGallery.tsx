"use client";

import { useState } from "react";
import DeptIcon from "@/components/marketplace/DeptIcon";

export default function GearGallery({ photos, title, dept }: { photos: string[]; title: string; dept: string }) {
  const [i, setI] = useState(0);
  if (!photos.length) return <div className="aspect-[4/3] rounded-xl bg-gradient-to-br from-zinc-700 to-zinc-950 grid place-items-center text-emerald-300" aria-hidden="true"><DeptIcon dept={dept} className="w-20 h-20" /></div>;
  return (
    <div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photos[i]} alt={`${title}, photo ${i + 1} of ${photos.length}`} className="w-full aspect-[4/3] object-contain rounded-xl bg-gray-100 dark:bg-zinc-950" />
      {photos.length > 1 && (
        <div className="mt-2 grid grid-cols-5 sm:grid-cols-8 gap-2">
          {photos.map((p, k) => (
            <button key={p} type="button" onClick={() => setI(k)} aria-label={`Show photo ${k + 1}`} aria-pressed={k === i} className={`rounded-lg overflow-hidden ring-2 ${k === i ? "ring-emerald-600" : "ring-transparent hover:ring-gray-300"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p} alt="" className="w-full aspect-square object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
