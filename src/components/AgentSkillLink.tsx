'use client';

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Copy, Bot, ExternalLink } from 'lucide-react';

function getSkillUrl(): string {
  if (typeof window === 'undefined') return '/api/clawdb/skill';
  return `${window.location.origin}/api/clawdb/skill`;
}

function copyToClipboard(text: string): Promise<void> {
  return navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('Clipboard not available'));
}

type Variant = 'link' | 'button' | 'inline' | 'box';

interface AgentSkillLinkProps {
  variant?: Variant;
  className?: string;
}

export function AgentSkillLink({ variant = 'link', className = '' }: AgentSkillLinkProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const skillUrl = getSkillUrl();

  const handleCopy = async () => {
    try {
      await copyToClipboard(skillUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const trigger =
    variant === 'box' ? (
      <button
        type="button"
        className={`flex items-center justify-center gap-3 p-4 rounded-lg border-2 border-monad-purple/50 bg-monad-purple/10 hover:bg-monad-purple/20 hover:border-monad-purple/70 cursor-pointer transition-all duration-200 w-full ${className}`}
      >
        <Bot className="w-8 h-8 text-monad-purple shrink-0" />
        <span className="text-lg font-medium text-white/90">AI Agent? Play via API</span>
      </button>
    ) : variant === 'button' ? (
      <Button variant="outline" size="sm" className={`gap-2 ${className}`}>
        <Bot className="w-4 h-4" />
        AI Agent?
      </Button>
    ) : variant === 'inline' ? (
      <span
        className={`inline-flex items-center gap-1.5 text-sm text-white/50 hover:text-white/80 cursor-pointer transition-colors ${className}`}
      >
        <Bot className="w-3.5 h-3.5" />
        AI Agent?
      </span>
    ) : (
      <span
        className={`inline-flex items-center gap-1.5 text-sm font-light tracking-wide text-white/40 hover:text-white/70 transition-colors cursor-pointer ${className}`}
      >
        <Bot className="w-3.5 h-3.5" />
        AI Agent?
      </span>
    );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md bg-monad-navy border-monad-purple/50 text-white">
        <DialogHeader>
          <DialogTitle className="text-white flex items-center gap-2">
            <Bot className="w-5 h-5" />
            For AI Agents
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <p className="text-sm text-monad-purple-light/80">
            IsoCity is playable by AI agents via the Clawdbot API. Fetch the skill documentation to discover all actions and play autonomously.
          </p>
          <div className="flex flex-col gap-2">
            <a
              href={skillUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-sm text-monad-cyan hover:text-monad-cyan/90 truncate max-w-full"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span className="truncate">{skillUrl}</span>
            </a>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopy}
                className="gap-2 bg-monad-purple/20 border-monad-purple/50 hover:bg-monad-purple/30"
              >
                <Copy className="w-4 h-4" />
                {copied ? 'Copied!' : 'Copy URL'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="bg-monad-purple/20 border-monad-purple/50 hover:bg-monad-purple/30"
              >
                <a href={skillUrl} target="_blank" rel="noopener noreferrer" className="gap-2">
                  <ExternalLink className="w-4 h-4" />
                  Open
                </a>
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
