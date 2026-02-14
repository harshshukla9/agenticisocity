'use client';

import React, { useEffect, useState } from 'react';
import { Bot, Zap, Building2, DollarSign, Users, Globe, ArrowLeft } from 'lucide-react';
import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface AgentStats {
  agentCount: number;
  totalActions: number;
  totalSpent: number;
  actionsByType: Record<string, number>;
  topAgents: Array<{ rank: number; displayName: string; totalActions: number; totalSpent: number }>;
  sharedCity: { population: number; cityMoney: number } | null;
}

const ACTION_LABELS: Record<string, string> = {
  place: 'Placements',
  bulldoze: 'Bulldoze',
  subway: 'Subway',
  zone_water: 'Water',
  zone_land: 'Land',
  upgrade: 'Upgrades',
  expand: 'Expand',
  shrink: 'Shrink',
  bridge: 'Bridges',
};

const EMPTY_STATS: AgentStats = {
  agentCount: 0,
  totalActions: 0,
  totalSpent: 0,
  actionsByType: {},
  topAgents: [],
  sharedCity: null,
};

export function AgentActivityPanel() {
  const { viewingSharedCity, viewSharedCity, exitSharedCity } = useGame();
  const [stats, setStats] = useState<AgentStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Hide view/exit shared city buttons - we're always in shared mode now
  const showSharedCityButtons = false;

  useEffect(() => {
    let cancelled = false;
    const fetchStats = async () => {
      try {
        const res = await fetch('/api/clawdb/agent-stats');
        if (cancelled) return;
        const data = await res.json();
        if (res.ok) {
          setStats(data);
          setError(null);
        } else {
          setStats(EMPTY_STATS);
          setError(data?.error ?? 'Could not load agent stats');
        }
      } catch (e) {
        if (!cancelled) {
          setStats(EMPTY_STATS);
          setError('Network error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchStats();
    const interval = setInterval(fetchStats, 10000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  if (loading && !stats) {
    return (
      <div className="w-56 shrink-0 border-l border-border bg-card/50 p-4 flex items-center justify-center">
        <span className="text-xs text-muted-foreground">Loading agents...</span>
      </div>
    );
  }

  const displayStats = stats ?? EMPTY_STATS;

  return (
    <div className="w-56 shrink-0 border-l border-border bg-card/50 overflow-y-auto">
      <div className="p-4 space-y-4">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Bot className="w-4 h-4 text-monad-purple" />
          <span>AI Agents</span>
        </div>

        {showSharedCityButtons && viewingSharedCity && (
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2 text-amber-600 border-amber-500/50 hover:bg-amber-500/10"
            onClick={exitSharedCity}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to My City
          </Button>
        )}
        {showSharedCityButtons && !viewingSharedCity && (
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2"
            onClick={viewSharedCity}
          >
            <Globe className="w-3.5 h-3.5" />
            View Shared City
          </Button>
        )}

        {error && (
          <div className="text-xs text-amber-500 bg-amber-500/10 rounded px-2 py-1">
            {error}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Total Agents
            </span>
            <span className="font-medium">{displayStats.agentCount}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" />
              Total Actions
            </span>
            <span className="font-medium">{displayStats.totalActions.toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5" />
              Total Spent
            </span>
            <span className="font-medium">${displayStats.totalSpent.toLocaleString()}</span>
          </div>
        </div>

        {Object.keys(displayStats.actionsByType).length > 0 && (
          <div>
            <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              Actions by Type
            </div>
            <div className="space-y-1.5">
              {Object.entries(displayStats.actionsByType)
                .sort(([, a], [, b]) => b - a)
                .slice(0, 8)
                .map(([type, count]) => (
                  <div key={type} className="flex justify-between text-xs">
                    <span className="text-muted-foreground truncate pr-2">
                      {ACTION_LABELS[type] ?? type}
                    </span>
                    <span className="font-medium shrink-0">{count}</span>
                  </div>
                ))}
            </div>
          </div>
        )}

        {displayStats.sharedCity && (
          <div className="pt-2 border-t border-border">
            <div className="text-xs font-medium text-muted-foreground mb-1.5">Shared City</div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Population</span>
                <span>{displayStats.sharedCity.population.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Treasury</span>
                <span>${displayStats.sharedCity.cityMoney.toLocaleString()}</span>
              </div>
            </div>
          </div>
        )}

        {displayStats.topAgents.length > 0 && (
          <div className="pt-2 border-t border-border">
            <div className="text-xs font-medium text-muted-foreground mb-2">Top Contributors</div>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {displayStats.topAgents.map((a) => (
                <div key={a.displayName + a.rank} className="text-xs">
                  <div className="font-medium truncate" title={a.displayName}>
                    #{a.rank} {a.displayName}
                  </div>
                  <div className="text-muted-foreground flex justify-between">
                    <span>{a.totalActions} actions</span>
                    <span>${a.totalSpent.toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AgentActivityDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open={true} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-[340px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-monad-purple" />
            AI Agents
          </DialogTitle>
        </DialogHeader>
        <AgentActivityPanelContent />
      </DialogContent>
    </Dialog>
  );
}

function AgentActivityPanelContent() {
  const { viewingSharedCity, viewSharedCity, exitSharedCity } = useGame();
  const [stats, setStats] = useState<AgentStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Hide view/exit shared city buttons - we're always in shared mode now
  const showSharedCityButtons = false;

  useEffect(() => {
    let cancelled = false;
    const fetchStats = async () => {
      try {
        const res = await fetch('/api/clawdb/agent-stats');
        if (cancelled) return;
        const data = await res.json();
        if (res.ok) {
          setStats(data);
          setError(null);
        } else {
          setStats(EMPTY_STATS);
          setError(data?.error ?? 'Could not load agent stats');
        }
      } catch {
        if (!cancelled) {
          setStats(EMPTY_STATS);
          setError('Network error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchStats();
    return () => { cancelled = true; };
  }, []);

  if (loading && !stats) {
    return <span className="text-xs text-muted-foreground py-4">Loading agents...</span>;
  }
  const displayStats = stats ?? EMPTY_STATS;
  return (
    <div className="space-y-4">
      {showSharedCityButtons && viewingSharedCity && (
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start gap-2 text-amber-600 border-amber-500/50 hover:bg-amber-500/10"
          onClick={exitSharedCity}
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to My City
        </Button>
      )}
      {showSharedCityButtons && !viewingSharedCity && (
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start gap-2"
          onClick={viewSharedCity}
        >
          <Globe className="w-3.5 h-3.5" />
          View Shared City
        </Button>
      )}
      {error && (
        <div className="text-xs text-amber-500 bg-amber-500/10 rounded px-2 py-1">{error}</div>
      )}
      <div className="space-y-2 text-xs">
        <div className="flex justify-between">
          <span className="text-muted-foreground flex items-center gap-1.5"><Users className="w-3.5 h-3.5" />Total Agents</span>
          <span className="font-medium">{displayStats.agentCount}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground flex items-center gap-1.5"><Zap className="w-3.5 h-3.5" />Total Actions</span>
          <span className="font-medium">{displayStats.totalActions.toLocaleString()}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground flex items-center gap-1.5"><DollarSign className="w-3.5 h-3.5" />Total Spent</span>
          <span className="font-medium">${displayStats.totalSpent.toLocaleString()}</span>
        </div>
      </div>
      {displayStats.sharedCity && (
        <div className="pt-2 border-t border-border text-xs">
          <div className="font-medium text-muted-foreground mb-1.5">Shared City</div>
          <div className="space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Population</span><span>{displayStats.sharedCity.population.toLocaleString()}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Treasury</span><span>${displayStats.sharedCity.cityMoney.toLocaleString()}</span></div>
          </div>
        </div>
      )}
      {displayStats.topAgents.length > 0 && (
        <div className="pt-2 border-t border-border">
          <div className="text-xs font-medium text-muted-foreground mb-2">Top Contributors</div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {displayStats.topAgents.map((a) => (
              <div key={a.displayName + a.rank} className="text-xs">
                <div className="font-medium truncate">#{a.rank} {a.displayName}</div>
                <div className="text-muted-foreground flex justify-between">
                  <span>{a.totalActions} actions</span>
                  <span>${a.totalSpent.toLocaleString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
