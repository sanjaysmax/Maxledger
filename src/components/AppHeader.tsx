import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  HelpCircle,
  RefreshCw
} from "lucide-react";
import BrandMark from "./shared/BrandMark";
import { NAV_TABS, SYNC_LABELS, type SyncState, type Tab } from "../appConfig";

type Props = {
  activeTab: Tab;
  syncState: SyncState;
  onRetrySync: () => void;
  onOpenHelp: () => void;
  balanceVisible: boolean;
  onToggleBalance: () => void;
};

export default function AppHeader({
  activeTab,
  syncState,
  onRetrySync,
  onOpenHelp,
  balanceVisible,
  onToggleBalance
}: Props) {
  return (
    <header className="topbar">
      <div className="brand">
        <BrandMark className="brand-mark" size={40} />

        <div>
          <h1>MaxLedger</h1>
          <small className="topbar-screen">
            {NAV_TABS.find(tab => tab.id === activeTab)?.label ?? "Help"}
          </small>
        </div>
      </div>

      <div className="topbar-actions">
        {syncState !== "idle" && (
          <button
            type="button"
            className={`sync-pill sync-${syncState}`}
            onClick={onRetrySync}
            disabled={syncState === "syncing" || syncState === "synced"}
            aria-label={SYNC_LABELS[syncState]}
            title={SYNC_LABELS[syncState]}
          >
            {syncState === "synced" && <Cloud />}
            {syncState === "syncing" && <RefreshCw />}
            {(syncState === "offline" || syncState === "local") && <CloudOff />}
            {syncState === "error" && <AlertTriangle />}
            <span>{SYNC_LABELS[syncState]}</span>
          </button>
        )}

        <button
          type="button"
          className="icon-button"
          onClick={onOpenHelp}
          aria-label="Help and tutorials"
          title="Help and tutorials"
        >
          <HelpCircle />
        </button>

        <button
          type="button"
          className="icon-button"
          onClick={onToggleBalance}
          aria-label="Hide balance"
          aria-pressed={!balanceVisible}
          title={balanceVisible ? "Hide balance" : "Show balance"}
        >
          {balanceVisible ? <Eye /> : <EyeOff />}
        </button>
      </div>
    </header>
  );
}
