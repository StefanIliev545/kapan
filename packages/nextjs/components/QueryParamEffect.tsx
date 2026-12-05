"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

interface QueryParamEffectProps {
  name: string;
  onChange: (value: string | null) => void;
}

// Mount inside a local Suspense boundary. A wallet URL override should not
// suspend the market directory or the rest of the wallet providers during export.
export function QueryParamEffect({ name, onChange }: QueryParamEffectProps) {
  const value = useSearchParams().get(name);
  useEffect(() => onChange(value), [value, onChange]);
  return null;
}
