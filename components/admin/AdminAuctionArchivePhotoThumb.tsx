"use client";

import { AdminFallbackImg } from "@/components/admin/AdminFallbackImg";

export function AdminAuctionArchivePhotoThumb({ src, alt }: { src: string; alt: string }) {
  return <AdminFallbackImg src={src} alt={alt} className="h-24 w-full rounded-md object-cover" />;
}