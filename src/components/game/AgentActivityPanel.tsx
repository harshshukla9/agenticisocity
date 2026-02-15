'use client';

import React, { useEffect, useState } from 'react';
import { Bot, Zap, Building2, DollarSign, Users, Globe, ArrowLeft, History, User } from 'lucide-react';
import { useGame } from '@/context/GameContext';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface CityEvent {
  id: string;
  timestamp: string;
  type: string;
  actor: 'agent' | 'human';
  actorDisplayName?: string;
  actorId?: string;
  tool?: string;
  x?: number;
  y?: number;
  description: string;
}

interface AgentStats {
  agentCount: number;
  totalActions: number;
  totalSpent: number;
  actionsByType: Record<string, number>;
  topAgents: Array<{ rank: number; displayName: string; totalActions: number; totalSpent: number }>;
  sharedCity: { population: number; cityMoney: number } | null;
  eventLog?: CityEvent[];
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
  eventLog: [],
};

function formatEventTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = (now.getTime() - d.getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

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
          if (data.eventLog?.length) {
            console.log(`[ActivityPanel] Loaded ${data.eventLog.length} events, ${data.agentCount} agents`);
          }
          setStats(data);
          setError(null);
        } else {
          setStats(EMPTY_STATS);
          setError(data?.error ?? 'Could not load agent stats');
        }
      } catch (e) {
        if (!cancelled) {
          console.error('[ActivityPanel] Fetch error:', e);
          setStats(EMPTY_STATS);
          setError('Network error');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchStats();
    const interval = setInterval(fetchStats, 5000);
    const onActionDone = () => {
      // Small delay to let the DB write complete before re-fetching
      setTimeout(() => fetchStats(), 300);
    };
    window.addEventListener('shared-city-action-done', onActionDone);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('shared-city-action-done', onActionDone);
    };
  }, []);

  if (loading && !stats) {
    return (
      <div className="w-72 shrink-0 border-l border-border bg-card/50 p-4 flex items-center justify-center">
        <span className="text-xs text-muted-foreground">Loading...</span>
      </div>
    );
  }

  const displayStats = stats ?? EMPTY_STATS;
  const eventLog = displayStats.eventLog ?? [];

  return (
    <div className="w-72 shrink-0 border-l border-border bg-card/50 overflow-y-auto flex flex-col max-h-full">
      <div className="p-4 space-y-4 flex-1 min-h-0">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Bot className="w-4 h-4 text-monad-purple" />
          <span>Activity</span>
        </div>

        {/* Event log - what building placed, every event */}
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5 shrink-0">
            <History className="w-3.5 h-3.5" />
            Event Log
          </div>
          <div className="space-y-1.5 overflow-y-auto flex-1 min-h-0 pr-1 max-h-48">
            {eventLog.length === 0 ? (
              <div className="text-xs text-muted-foreground py-2">No events yet</div>
            ) : (
              [...eventLog].reverse().slice(0, 50).map((ev) => (
                <div
                  key={ev.id}
                  className={`text-xs py-1.5 px-2 rounded border-l-2 ${
                    ev.actor === 'agent'
                      ? 'border-l-violet-500/60 bg-violet-500/5'
                      : 'border-l-sky-500/60 bg-sky-500/5'
                  }`}
                  title={ev.timestamp}
                >
                  <div className="font-medium text-foreground/90 leading-tight">{ev.description}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
                    {ev.actor === 'agent' ? <Bot className="w-2.5 h-2.5" /> : <User className="w-2.5 h-2.5" />}
                    {formatEventTime(ev.timestamp)}
                  </div>
                </div>
              ))
            )}
          </div>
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

        <div className="pt-2 border-t border-border">
          <div className="text-xs font-medium text-muted-foreground mb-2">Stats (from DB)</div>
        </div>
        <div className="space-y-2 -mt-1">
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
          <div className="pt-1">
            <div className="text-xs font-medium text-muted-foreground mb-1.5 flex items-center gap-1.5">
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
  const eventLog = displayStats.eventLog ?? [];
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
      {eventLog.length > 0 && (
        <div>
          <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5" />
            Recent Events
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {[...eventLog].reverse().slice(0, 20).map((ev) => (
              <div
                key={ev.id}
                className={`text-xs py-1.5 px-2 rounded border-l-2 ${
                  ev.actor === 'agent' ? 'border-l-violet-500/60 bg-violet-500/5' : 'border-l-sky-500/60 bg-sky-500/5'
                }`}
              >
                <div className="font-medium">{ev.description}</div>
                <div className="text-[10px] text-muted-foreground mt-0.5">{formatEventTime(ev.timestamp)}</div>
              </div>
            ))}
          </div>
        </div>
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
