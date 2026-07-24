"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { LoadingScreen } from "@/components/ui/loading-screen";
import type { StrategyPnl } from "@/lib/api";

type PnlChartProps = {
  data: StrategyPnl[];
  titleFor: (strategyId: string) => string;
  variant?: "donut" | "bar";
  className?: string;
  height?: number;
};

type PnlHeadlineProps = {
  total: number;
  label?: string;
  className?: string;
};

export const PnlChart = dynamic(
  () => import("@/components/charts/pnl-chart").then((m) => m.PnlChart),
  {
    ssr: false,
    loading: () => <LoadingScreen label="Loading chart" />,
  }
) as ComponentType<PnlChartProps>;

export const PnlHeadline = dynamic(
  () => import("@/components/charts/pnl-chart").then((m) => m.PnlHeadline),
  { ssr: false }
) as ComponentType<PnlHeadlineProps>;
