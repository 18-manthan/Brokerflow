"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  api,
  type BrokerAccount,
  type ExecutionMode,
  type SignalMode,
  type Subscription,
  type SubscriptionUpdateBody,
} from "@/lib/api";

export function SubscriptionSettingsPanel({
  subscription,
  accounts,
  token,
  onUpdated,
}: {
  subscription: Subscription;
  accounts: BrokerAccount[];
  token: string;
  onUpdated: () => void;
}) {
  const [executionMode, setExecutionMode] = useState<ExecutionMode>(
    subscription.execution_mode ?? "paper"
  );
  const [signalMode, setSignalMode] = useState<SignalMode>(subscription.signal_mode ?? "auto");
  const [brokerAccountId, setBrokerAccountId] = useState(subscription.broker_account_id ?? "");
  const [maxNotional, setMaxNotional] = useState(
    subscription.max_notional_per_trade?.toString() ?? ""
  );
  const [maxDailyLoss, setMaxDailyLoss] = useState(
    subscription.max_daily_loss?.toString() ?? ""
  );
  const [maxOpenPositions, setMaxOpenPositions] = useState(
    subscription.max_open_positions?.toString() ?? ""
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const paperAccounts = accounts.filter((a) => a.broker_id === "paper");
  const liveAccounts = accounts.filter((a) => a.broker_id !== "paper");
  const modeAccounts = executionMode === "paper" ? paperAccounts : liveAccounts;

  function pickBrokerForMode(mode: ExecutionMode) {
    const pool = mode === "paper" ? paperAccounts : liveAccounts;
    if (pool[0]) setBrokerAccountId(pool[0].id);
    else setBrokerAccountId("");
  }

  async function save() {
    setBusy(true);
    setError(null);
    const body: SubscriptionUpdateBody = {
      execution_mode: executionMode,
      signal_mode: signalMode,
      broker_account_id: brokerAccountId || null,
      max_notional_per_trade: maxNotional ? Number(maxNotional) : null,
      max_daily_loss: maxDailyLoss ? Number(maxDailyLoss) : null,
      max_open_positions: maxOpenPositions ? Number(maxOpenPositions) : null,
    };
    try {
      await api.updateSubscription(token, subscription.id, body);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-lg border border-border p-4">
      <div>
        <h4 className="text-sm font-semibold">Execution settings</h4>
        <p className="text-xs text-muted-foreground">
          Paper routes to simulated fills; live uses your linked real broker (when available).
        </p>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Execution mode">
          <Select
            value={executionMode}
            onChange={(e) => {
              const mode = e.target.value as ExecutionMode;
              setExecutionMode(mode);
              pickBrokerForMode(mode);
            }}
          >
            <option value="paper">Paper trading</option>
            <option value="live">Live trading</option>
          </Select>
        </Field>
        <Field label="Signal mode">
          <Select value={signalMode} onChange={(e) => setSignalMode(e.target.value as SignalMode)}>
            <option value="auto">Auto-execute</option>
            <option value="approve">Approve each signal</option>
            <option value="notify_only">Notify only (no orders)</option>
          </Select>
        </Field>
      </div>

      {modeAccounts.length > 0 ? (
        <Field label={`${executionMode === "paper" ? "Paper" : "Live"} broker account`}>
          <Select value={brokerAccountId} onChange={(e) => setBrokerAccountId(e.target.value)}>
            {modeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.display_name || a.broker_id} ({a.external_account_id})
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <Alert>
          No {executionMode} broker linked. Link an account on the dashboard first.
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Max $ per trade">
          <Input
            type="number"
            min={0}
            placeholder="No cap"
            value={maxNotional}
            onChange={(e) => setMaxNotional(e.target.value)}
          />
        </Field>
        <Field label="Max daily loss ($)">
          <Input
            type="number"
            min={0}
            placeholder="No cap"
            value={maxDailyLoss}
            onChange={(e) => setMaxDailyLoss(e.target.value)}
          />
        </Field>
        <Field label="Max open positions">
          <Input
            type="number"
            min={1}
            placeholder="No cap"
            value={maxOpenPositions}
            onChange={(e) => setMaxOpenPositions(e.target.value)}
          />
        </Field>
      </div>

      <Button type="button" onClick={save} disabled={busy}>
        {busy ? "Saving…" : "Save settings"}
      </Button>
    </div>
  );
}
