"use client";

import { useEffect } from "react";
import { addRecent, type RecentGear } from "@/lib/gear/recent";

/** Adds this listing to the browser's "Recently viewed" row on the Marketplace. */
export default function RememberView(props: RecentGear) {
  const { id, title, pricePence, photo, dept } = props;
  useEffect(() => { addRecent({ id, title, pricePence, photo, dept }); }, [id, title, pricePence, photo, dept]);
  return null;
}
