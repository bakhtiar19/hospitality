'use client';

import React, { useState } from 'react';
import { BookOpen, CheckCircle2, X } from 'lucide-react';
import { JournalManager } from '../../../../components/finance/journal-manager';

export default function FinanceJournalsPage() {
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 p-4 bg-foreground text-background rounded-2xl shadow-2xl text-xs font-semibold animate-in fade-in slide-in-from-bottom-3 max-w-md">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
          <span className="flex-1">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="p-1 hover:bg-background/20 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <BookOpen className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
          Jurnal
        </h1>
      </div>

      <JournalManager onNotify={triggerToast} />
    </div>
  );
}
