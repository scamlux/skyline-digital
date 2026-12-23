"use client";

import { useEffect } from "react";
import { captureLeadContext } from "@/lib/leadContext";

/** Запоминает, откуда пришёл клиент, на первой странице визита. */
export function LeadContextCapture() {
  useEffect(captureLeadContext, []);
  return null;
}
