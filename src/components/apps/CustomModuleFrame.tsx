import { ExternalLink, Shield } from 'lucide-react';
import type { CustomModuleApp } from '../../types/os';

export function CustomModuleFrame({ app }: { app: CustomModuleApp }) {
  return (
    <div className="h-full w-full flex flex-col bg-[#070b14] text-white">
      <div className="px-4 py-2 border-b border-white/10 bg-slate-900/70 flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="font-bold truncate">{app.name}</span>
          <span className="text-[10px] text-slate-400 font-mono-num shrink-0">v{app.version}</span>
        </div>
        <a
          href={app.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[11px] text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 shrink-0"
        >
          <span>باز کردن جداگانه</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
      <iframe
        src={app.url}
        title={app.name}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        referrerPolicy="no-referrer"
        className="flex-1 w-full border-0 bg-slate-950"
      />
    </div>
  );
}
