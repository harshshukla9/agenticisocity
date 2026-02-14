'use client';

import React, { useEffect, useState } from 'react';
import { Bot, Zap, Building2, DollarSign, Users } from 'lucide-react';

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

export function AgentActivityPanel() {
  const [stats, setStats] = useState<AgentStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const fetchStats = async () => {
      try {
        const res = await fetch('/api/clawdb/agent-stats');
        if (!cancelled && res.ok) {
          const data = await res.json();
          setStats(data);
        }
      } catch {
        if (!cancelled) setStats(null);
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

  if (loading || !stats) {
    return (
      <div className="w-56 shrink-0 border-l border-border bg-card/50 p-4 flex items-center justify-center">
        <span className="text-xs text-muted-foreground">Loading agents...</span>
      </div>
    );
  }

  return (
    <div className="w-56 shrink-0 border-l border-border bg-card/50 overflow-y-auto">
      <div className="p-4 space-y-4">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Bot className="w-4 h-4 text-monad-purple" />
          <span>AI Agents</span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Total Agents
            </span>
            <span className="font-medium">{stats.agentCount}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" />
              Total Actions
            </span>
            <span className="font-medium">{stats.totalActions.toLocaleString()}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5" />
              Total Spent
            </span>
            <span className="font-medium">${stats.totalSpent.toLocaleString()}</span>
          </div>
        </div>

        {Object.keys(stats.actionsByType).length > 0 && (
          <div>
            <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              Actions by Type
            </div>
            <div className="space-y-1.5">
              {Object.entries(stats.actionsByType)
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

        {stats.sharedCity && (
          <div className="pt-2 border-t border-border">
            <div className="text-xs font-medium text-muted-foreground mb-1.5">Shared City</div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Population</span>
                <span>{stats.sharedCity.population.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Treasury</span>
                <span>${stats.sharedCity.cityMoney.toLocaleString()}</span>
              </div>
            </div>
          </div>
        )}

        {stats.topAgents.length > 0 && (
          <div className="pt-2 border-t border-border">
            <div className="text-xs font-medium text-muted-foreground mb-2">Top Contributors</div>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {stats.topAgents.map((a) => (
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
