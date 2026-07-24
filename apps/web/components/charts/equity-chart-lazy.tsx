"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { LoadingScreen } from "@/components/ui/loading-screen";

type EquityChartProps = {
  data: Record<string, unknown>[];
  xKey: string;
  yKey: string;
  formatX?: (value: unknown) => string;
  formatY?: (value: number) => string;
  height?: number;
  emptyTitle?: string;
  emptyDescription?: string;
};

export const EquityChart = dynamic(
  () => import("@/components/charts/equity-chart").then((m) => m.EquityChart),
  {
    ssr: false,
    loading: () => <LoadingScreen label="Loading chart" />,
  }
) as ComponentType<EquityChartProps>;
