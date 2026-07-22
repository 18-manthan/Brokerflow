"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { LoadingScreen } from "@/components/ui/loading-screen";
import type { LivePriceChartProps } from "@/components/charts/live-price-chart";

export const LivePriceChart = dynamic(
  () => import("@/components/charts/live-price-chart").then((m) => m.LivePriceChart),
  {
    ssr: false,
    loading: () => <LoadingScreen label="Loading chart" />,
  }
) as ComponentType<LivePriceChartProps>;
