"use client";

import { Package } from "lucide-react";
import { useState, type ReactNode } from "react";
import { panelProductImageSources, type PanelProductImageSize } from "@/lib/panel-product-images";
import styles from "./ProductThumbnail.module.css";

const dimensions = { thumbnail: 40, card: 192, cover: 256 } as const;

export function ProductThumbnailPhoto({ imageUrl, storeId, size = "thumbnail", width = dimensions[size], height = dimensions[size], draggable, alt = "", className = styles.image, loading = "lazy", fallback = <Package size={20} aria-hidden="true" /> }: Readonly<{
  imageUrl: string;
  storeId?: string;
  size?: PanelProductImageSize;
  width?: number;
  height?: number;
  draggable?: boolean;
  alt?: string;
  className?: string;
  loading?: "lazy" | "eager";
  fallback?: ReactNode;
}>) {
  const [stage, setStage] = useState<"optimized" | "original" | "failed">("optimized");
  const rendition = stage === "optimized" ? panelProductImageSources(imageUrl, storeId, size) : undefined;
  return stage === "failed" ? fallback : (
    <img
      className={className}
      src={rendition?.src ?? imageUrl}
      srcSet={rendition?.srcSet}
      alt={alt}
      width={width}
      height={height}
      draggable={draggable}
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
