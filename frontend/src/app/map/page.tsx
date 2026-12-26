"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function MapRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/dashboard#supply-map");
  }, [router]);
  return null;
}
