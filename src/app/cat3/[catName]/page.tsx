"use client";

import React from "react";
import { useParams } from "next/navigation";
import { Cat3DetailView } from "@/features/cat3/Cat3View";

export default function Cat3DetailPage() {
  const params = useParams<{ catName: string }>();
  const raw = params?.catName || "";
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  return <Cat3DetailView category3={decoded} />;
}
