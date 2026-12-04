"use client";

import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { onceImgOnError } from "@/lib/img-on-error-once";

/**
 * Hides broken `<img>` after first error; parent background / `fallback` stays visible.
 */
export function AdminFallbackImg({
  src,
  fallback = null,
  alt = "",
  onError,
  ...rest
}: ImgHTMLAttributes<HTMLImageElement> & {
  src: string;
  fallback?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (failed) return <>{fallback}</>;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...rest}
      src={src}
      alt={alt}
      onError={(e) => {
        onceImgOnError(setFailed)(e);
        onError?.(e);
      }}
    />
  );
}