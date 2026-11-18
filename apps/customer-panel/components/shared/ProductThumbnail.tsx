"use client";

import { Package } from "lucide-react";
import { useState, type ReactNode } from "react";
import { panelProductImageSources } from "@/lib/panel-product-images";
import styles from "./ProductThumbnail.module.css";

export function ProductThumbnailPhoto({ imageUrl, storeId, alt = "", className = styles.image, loading = "lazy", fallback = <Package size={20} aria-hidden="true" /> }: Readonly<{
  imageUrl: string;
  storeId?: string;
  alt?: string;
  className?: string;
  loading?: "lazy" | "eager";
  fallback?: ReactNode;
}>) {
  const [stage, setStage] = useState<"optimized" | "original" | "failed">("optimized");
  const rendition = stage === "optimized" ? panelProductImageSources(imageUrl, storeId) : undefined;
  return stage === "failed" ? fallback : (
    <img
      className={className}
      src={rendition?.src ?? imageUrl}
      srcSet={rendition?.srcSet}
      alt={alt}
      width={40}
      height={40}
      loading={loading}
      decoding="async"
      onError={() => setStage(rendition ? "original" : "failed")}
    />
  );
}

export function ProductThumbnail({ imageUrl, className, storeId, loading }: Readonly<{
  imageUrl?: string | null;
  className: string;
  storeId?: string;
  loading?: "lazy" | "eager";
}>) {
  const source = imageUrl?.trim();
  return (
    <span className={`${styles.thumbnail} ${className}`} aria-hidden="true">
      {source ? <ProductThumbnailPhoto key={`${storeId ?? ""}:${source}`} imageUrl={source} storeId={storeId} loading={loading} /> : <Package size={20} aria-hidden="true" />}
    </span>
  );
}
