import React from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';

interface OfflineIndicatorProps {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  onSyncNow?: () => void;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({
  isOnline,
  pendingCount,
  isSyncing,
  onSyncNow,
}) => {
  if (isOnline && pendingCount === 0 && !isSyncing) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium shadow-lg border transition-all duration-200 ${
        !isOnline
          ? 'bg-amber-500 text-white border-amber-600'
          : 'bg-indigo-600 text-white border-indigo-700'
      }`}
    >
      {!isOnline ? (
        <>
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            Offline mode · {pendingCount > 0 ? `${pendingCount} queued to sync` : 'Cached data active'}
          </span>
        </>
      ) : isSyncing ? (
        <>
          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>Syncing {pendingCount} offline updates...</span>
        </>
      ) : (
        <button
          type="button"
          onClick={onSyncNow}
          className="inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{pendingCount} pending · Tap to sync</span>
        </button>
      )}
    </div>
  );
};
