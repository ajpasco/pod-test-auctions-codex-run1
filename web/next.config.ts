import type { NextConfig } from "next";
import { PHASE_PRODUCTION_SERVER } from "next/constants";
import { webSettings } from "./lib/env";

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_SERVER) webSettings();
  return {
    poweredByHeader: false,
    agentRules: false,
    experimental: { agentUpgrade: false },
  };
}
