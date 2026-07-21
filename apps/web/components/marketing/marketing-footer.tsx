import Link from "next/link";
import { Brand } from "@/components/layout/brand";

export function MarketingFooter() {
  return (
    <footer className="border-t border-border bg-muted/30">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4 sm:col-span-2">
            <Brand href="/" />
            <p className="max-w-sm text-sm text-muted-foreground">
              Multi-broker trading and strategy marketplace. Connect your account, subscribe to
              strategies, and automate execution — non-custodial by design.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">Product</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><a href="#features" className="hover:text-foreground">Features</a></li>
              <li><Link href="/marketplace" className="hover:text-foreground">Marketplace</Link></li>
              <li><a href="#how-it-works" className="hover:text-foreground">How it works</a></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">Get started</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><Link href="/login" className="hover:text-foreground">Sign in</Link></li>
              <li><Link href="/login" className="hover:text-foreground">Create account</Link></li>
            </ul>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Brokerflow. All rights reserved.</p>
          <p>Non-custodial · Paper &amp; live brokers · Built for traders &amp; gurus</p>
        </div>
      </div>
    </footer>
  );
}
