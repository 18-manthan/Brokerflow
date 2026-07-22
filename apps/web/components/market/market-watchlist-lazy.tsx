"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { LoadingScreen } from "@/components/ui/loading-screen";
import type { MarketWatchlistProps } from "@/components/market/market-watchlist";

export const MarketWatchlist = dynamic(
  () => import("@/components/market/market-watchlist").then((m) => m.MarketWatchlist),
  {
    ssr: false,
    loading: () => <LoadingScreen label="Loading watchlist" />,
  }
) as ComponentType<MarketWatchlistProps>;
