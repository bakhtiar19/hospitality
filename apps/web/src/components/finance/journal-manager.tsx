'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  Scale,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  COA_ACCOUNT_TYPE_OPTIONS,
  CoaAccount,
  JournalEntry,
  JournalLineInput,
  createJournal,
  deleteJournal,
  fetchCoaList,
  fetchJournalList,
  postJournal,
  updateJournal,
  voidJournal,
} from '../../lib/accounting-api';
import { formatCurrency } from '../../lib/utils';

interface JournalManagerProps {
  onNotify: (msg: string) => void;
  coaRefreshKey?: number;
}

interface EditableLine {
  key: string;
  accountId: string;
  debit: string;
  credit: string;
  memo: string;
}

const makeEmptyLine = (): EditableLine => ({
  key: Math.random().toString(36).slice(2, 10),
  accountId: '',
  debit: '0',
  credit: '0',
  memo: '',
});

export function JournalManager({ onNotify, coaRefreshKey = 0 }: JournalManagerProps) {
  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [accounts, setAccounts] = useState<CoaAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'POSTED' | 'DRAFT' | 'VOID'>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingJournal, setEditingJournal] = useState<JournalEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [entryNumber, setEntryNumber] = useState('');
  const [reference, setReference] = useState('');
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<EditableLine[]>([makeEmptyLine(), makeEmptyLine()]);

  // Detail Modal
  const [detailJournal, setDetailJournal] = useState<JournalEntry | null>(null);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [journalList, coaList] = await Promise.all([
        fetchJournalList({
          status: statusFilter,
          search: searchQuery,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
        fetchCoaList({ includeInactive: false }),
      ]);
      setJournals(journalList);
      setAccounts(coaList);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memuat data jurnal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter, coaRefreshKey]);

  const stats = useMemo(() => {
    let postedCount = 0;
    let postedTotal = 0;
    let draftCount = 0;
    let voidCount = 0;
    for (const j of journals) {
      if (j.status === 'POSTED') {
        postedCount += 1;
        postedTotal += Number(j.totalDebit || 0);
      } else if (j.status === 'DRAFT') {
        draftCount += 1;
      } else if (j.status === 'VOID') {
        voidCount += 1;
      }
    }
    return {
      total: journals.length,
      postedCount,
      postedTotal,
      draftCount,
      voidCount,
    };
  }, [journals]);

  const groupedAccounts = useMemo(() => {
    const groups: Record<string, CoaAccount[]> = {
      Aset: [],
      Liabilitas: [],
      Ekuitas: [],
      Pendapatan: [],
      Beban: [],
    };
    for (const acc of accounts) {
      const group =
        COA_ACCOUNT_TYPE_OPTIONS.find((o) => o.value === acc.accountType)?.group || 'Aset';
      groups[group].push(acc);
    }
    return groups;
  }, [accounts]);

  const totals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const l of lines) {
      debit += Math.max(0, Math.round(Number(l.debit) || 0));
      credit += Math.max(0, Math.round(Number(l.credit) || 0));
    }
    return {
      debit,
      credit,
      diff: debit - credit,
      isBalanced: debit > 0 && debit === credit,
    };
  }, [lines]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openCreateModal = () => {
    setEditingJournal(null);
    setEntryDate(new Date().toISOString().slice(0, 10));
    setEntryNumber('');
    setReference('');
    setDescription('');
    setLines([makeEmptyLine(), makeEmptyLine()]);
    setModalOpen(true);
  };

  const openEditModal = (journal: JournalEntry) => {
    setEditingJournal(journal);
    setEntryDate(journal.entryDate.slice(0, 10));
    setEntryNumber(journal.entryNumber);
    setReference(journal.reference || '');
    setDescription(journal.description);
    setLines(
      journal.lines.map((l) => ({
        key: l.id,
        accountId: l.accountId,
        debit: String(Number(l.debit || 0)),
        credit: String(Number(l.credit || 0)),
        memo: l.memo || '',
      }))
    );
    setModalOpen(true);
  };

  const updateLine = (key: string, patch: Partial<EditableLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const removeLine = (key: string) => {
    if (lines.length <= 2) return;
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const autoBalanceLine = (key: string) => {
    let otherDebit = 0;
    let otherCredit = 0;
    for (const l of lines) {
      if (l.key === key) continue;
      otherDebit += Math.max(0, Math.round(Number(l.debit) || 0));
      otherCredit += Math.max(0, Math.round(Number(l.credit) || 0));
    }
    const diff = otherDebit - otherCredit;
    if (diff > 0) {
      updateLine(key, { debit: '0', credit: String(diff) });
    } else if (diff < 0) {
      updateLine(key, { debit: String(Math.abs(diff)), credit: '0' });
    }
  };

  const handleSubmit = async (targetStatus: 'DRAFT' | 'POSTED') => {
    if (!description.trim()) {
      alert('Deskripsi / keterangan jurnal wajib diisi.');
      return;
    }
    if (!totals.isBalanced) {
      alert('Total Debit dan Total Kredit harus seimbang dan lebih dari 0.');
      return;
    }

    const mappedLines: JournalLineInput[] = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.accountId) {
        alert(`Baris ${i + 1}: silakan pilih akun COA.`);
        return;
      }
      const debit = Math.max(0, Math.round(Number(l.debit) || 0));
      const credit = Math.max(0, Math.round(Number(l.credit) || 0));
      if (debit === 0 && credit === 0) {
        alert(`Baris ${i + 1}: isi nominal Debit atau Kredit.`);
        return;
      }
      if (debit > 0 && credit > 0) {
        alert(`Baris ${i + 1}: tidak boleh mengisi Debit dan Kredit sekaligus.`);
        return;
      }
      mappedLines.push({
        accountId: l.accountId,
        debit,
        credit,
        memo: l.memo.trim() || null,
      });
    }

    setSaving(true);
    try {
      const payload = {
        entryDate,
        entryNumber: entryNumber.trim() || undefined,
        reference: reference.trim() || null,
        description: description.trim(),
        status: targetStatus,
        lines: mappedLines,
      };
      if (editingJournal) {
        await updateJournal(editingJournal.id, payload);
        onNotify(`Jurnal "${editingJournal.entryNumber}" berhasil diperbarui.`);
      } else {
        const created = await createJournal(payload);
        onNotify(`Jurnal "${created.entryNumber}" berhasil disimpan sebagai ${targetStatus}.`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Gagal menyimpan jurnal.');
    } finally {
      setSaving(false);
    }
  };

  const handlePost = async (journal: JournalEntry) => {
    if (
      !confirm(
        `Posting jurnal "${journal.entryNumber}"? Setelah diposting, jurnal tidak bisa diedit.`
      )
    ) {
      return;
    }
    try {
      await postJournal(journal.id);
      onNotify(`Jurnal "${journal.entryNumber}" berhasil di-POST.`);
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Gagal mem-posting jurnal.');
    }
  };

  const handleVoid = async (journal: JournalEntry) => {
    if (!confirm(`Void (batalkan) jurnal "${journal.entryNumber}"?`)) return;
    try {
      await voidJournal(journal.id);
      onNotify(`Jurnal "${journal.entryNumber}" berhasil di-VOID.`);
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Gagal membatalkan jurnal.');
    }
  };

  const handleDelete = async (journal: JournalEntry) => {
    if (!confirm(`Hapus draft jurnal "${journal.entryNumber}"?`)) return;
    try {
      await deleteJournal(journal.id);
      onNotify(`Draft jurnal "${journal.entryNumber}" berhasil dihapus.`);
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Gagal menghapus draft jurnal.');
    }
  };

  const statusBadge = (status: JournalEntry['status']) => {
    switch (status) {
      case 'POSTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            POSTED
          </span>
        );
      case 'DRAFT':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            DRAFT
          </span>
        );
      case 'VOID':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-zinc-500/15 text-zinc-500 line-through">
            VOID
          </span>
        );
    }
  };

  return (
    <div className="space-y-5">
      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 bg-card border border-border rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Posted</span>
            <Scale className="w-4 h-4 text-primary" />
          </div>
          <div className="text-lg sm:text-2xl font-black font-mono text-foreground truncate">
            {formatCurrency(stats.postedTotal)}
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-card border border-border rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Total Jurnal</span>
            <FileText className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-lg sm:text-2xl font-black font-mono text-foreground">{stats.total}</div>
        </div>

        <div className="p-4 sm:p-5 bg-card border border-border rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">Draft</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-lg sm:text-2xl font-black font-mono text-amber-600">{stats.draftCount}</div>
        </div>

        <div className="p-4 sm:p-5 bg-card border border-border rounded-2xl shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium">COA Aktif</span>
            <BookOpen className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-lg sm:text-2xl font-black font-mono text-emerald-600">{accounts.length}</div>
        </div>
      </div>

      {/* Filter & Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-card border border-border rounded-2xl p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadData();
              }}
              placeholder="Cari nomor jurnal / keterangan..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-background border border-border rounded-xl"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 text-xs bg-background border border-border rounded-xl"
          >
            <option value="ALL">Semua Status</option>
            <option value="POSTED">POSTED</option>
            <option value="DRAFT">DRAFT</option>
            <option value="VOID">VOID</option>
          </select>

          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-2 text-xs bg-background border border-border rounded-xl"
            title="Dari Tanggal"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-2 text-xs bg-background border border-border rounded-xl"
            title="Sampai Tanggal"
          />
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-2 text-xs font-medium bg-background hover:bg-muted border border-border rounded-xl"
          >
            Terapkan
          </button>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={accounts.length === 0}
          title={accounts.length === 0 ? 'Buat akun COA aktif terlebih dahulu' : ''}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-xs disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Input Jurnal Manual
        </button>
      </div>

      {accounts.length === 0 && !loading && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-700 dark:text-amber-400 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          Belum ada akun COA aktif. Silakan tambah atau import COA di tab{' '}
          <strong>Daftar Akun (COA)</strong> sebelum membuat jurnal manual.
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-xl text-xs text-destructive flex items-center justify-between">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            {errorMsg}
          </span>
          <button onClick={loadData} className="underline font-semibold">
            Coba Lagi
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-card border border-border rounded-2xl p-14 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" />
          Memuat daftar jurnal...
        </div>
      ) : journals.length === 0 ? (
        <div className="bg-card border border-dashed border-border rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-foreground">Belum Ada Jurnal</h3>
          {accounts.length > 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-primary text-primary-foreground rounded-xl mt-2"
            >
              <Plus className="w-4 h-4" />
              Tambah Jurnal
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Card View */}
          <div className="md:hidden space-y-3">
            {journals.map((j) => {
              const isExpanded = !!expandedIds[j.id];
              return (
                <div
                  key={j.id}
                  className="bg-card border border-border rounded-2xl p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-xs text-primary">
                          {j.entryNumber}
                        </span>
                        {statusBadge(j.status)}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                        {j.entryDate.slice(0, 10)}
                        {j.reference ? ` • Ref: ${j.reference}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleExpand(j.id)}
                      className="px-2 py-1 rounded-lg bg-muted/60 text-[11px] font-semibold text-muted-foreground flex items-center gap-1"
                    >
                      {j.lines.length} baris
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="text-xs font-semibold text-foreground">{j.description}</div>

                  <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-muted/30 border border-border/60 text-[11px]">
                    <div>
                      <span className="text-muted-foreground block">Total Debit</span>
                      <span className="font-mono font-bold text-foreground">
                        {formatCurrency(Number(j.totalDebit))}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-muted-foreground block">Total Kredit</span>
                      <span className="font-mono font-bold text-foreground">
                        {formatCurrency(Number(j.totalCredit))}
                      </span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="space-y-1.5 pt-1 border-t border-border/60">
                      {j.lines.map((l) => (
                        <div
                          key={l.id}
                          className="flex items-center justify-between text-[11px] bg-background p-2 rounded-lg border border-border/50"
                        >
                          <div className="min-w-0 pr-2">
                            <span className="font-mono font-semibold">{l.account.code}</span>{' '}
                            <span className="truncate">{l.account.name}</span>
                          </div>
                          <div className="font-mono font-semibold whitespace-nowrap">
                            {Number(l.debit) > 0 ? (
                              <span className="text-blue-600">
                                D {formatCurrency(Number(l.debit))}
                              </span>
                            ) : (
                              <span className="text-purple-600">
                                K {formatCurrency(Number(l.credit))}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setDetailJournal(j)}
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-muted text-foreground font-semibold text-xs flex items-center justify-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Detail
                    </button>
                    {j.status === 'DRAFT' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(j)}
                          className="flex-1 py-1.5 px-2.5 rounded-xl bg-muted text-foreground font-semibold text-xs flex items-center justify-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePost(j)}
                          className="flex-1 py-1.5 px-2.5 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold text-xs flex items-center justify-center gap-1"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Post
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(j)}
                          className="py-1.5 px-3 rounded-xl bg-destructive/10 text-destructive font-semibold text-xs flex items-center justify-center"
                          title="Hapus Draft"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    {j.status === 'POSTED' && (
                      <button
                        type="button"
                        onClick={() => handleVoid(j)}
                        className="py-1.5 px-3 rounded-xl bg-destructive/10 text-destructive font-semibold text-xs flex items-center justify-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Void
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3.5 px-4 w-8"></th>
                  <th className="py-3.5 px-4">Tanggal</th>
                  <th className="py-3.5 px-4">No. Jurnal</th>
                  <th className="py-3.5 px-4">Keterangan & Referensi</th>
                  <th className="py-3.5 px-4 text-right">Total Debit</th>
                  <th className="py-3.5 px-4 text-right">Total Kredit</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {journals.map((j) => {
                  const isExpanded = !!expandedIds[j.id];
                  return (
                    <React.Fragment key={j.id}>
                      <tr className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggleExpand(j.id)}
                            className="p-1 rounded hover:bg-muted text-muted-foreground"
                            title="Lihat rincian baris"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-muted-foreground">
                          {j.entryDate.slice(0, 10)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono font-bold text-foreground">
                          {j.entryNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-foreground">{j.description}</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2">
                            {j.reference && <span>Ref: {j.reference}</span>}
                            <span>• {j.lines.length} baris akun</span>
                            {j.createdBy?.fullName && <span>• {j.createdBy.fullName}</span>}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold whitespace-nowrap">
                          {formatCurrency(Number(j.totalDebit))}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold whitespace-nowrap">
                          {formatCurrency(Number(j.totalCredit))}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {statusBadge(j.status)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailJournal(j)}
                              title="Lihat Voucher"
                              className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {j.status === 'DRAFT' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(j)}
                                  title="Edit Draft"
                                  className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePost(j)}
                                  title="Posting Jurnal"
                                  className="p-1.5 rounded-lg hover:bg-emerald-500/10 text-emerald-600"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(j)}
                                  title="Hapus Draft"
                                  className="p-1.5 rounded-lg hover:bg-destructive/10 text-destructive"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {j.status === 'POSTED' && (
                              <button
                                type="button"
                                onClick={() => handleVoid(j)}
                                title="Void Jurnal"
                                className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-muted/20">
                          <td colSpan={8} className="px-8 py-3">
                            <div className="border border-border rounded-xl overflow-hidden bg-background">
                              <table className="w-full text-[11px]">
                                <thead>
                                  <tr className="border-b border-border bg-muted/30 text-muted-foreground">
                                    <th className="py-1.5 px-3 text-left">Akun COA</th>
                                    <th className="py-1.5 px-3 text-left">Memo</th>
                                    <th className="py-1.5 px-3 text-right">Debit</th>
                                    <th className="py-1.5 px-3 text-right">Kredit</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {j.lines.map((l) => (
                                    <tr key={l.id}>
                                      <td className="py-1.5 px-3">
                                        <span className="font-mono font-semibold text-foreground">
                                          {l.account.code}
                                        </span>{' '}
                                        — {l.account.name}
                                      </td>
                                      <td className="py-1.5 px-3 text-muted-foreground">
                                        {l.memo || '-'}
                                      </td>
                                      <td className="py-1.5 px-3 text-right font-mono">
                                        {Number(l.debit) > 0 ? formatCurrency(Number(l.debit)) : '-'}
                                      </td>
                                      <td className="py-1.5 px-3 text-right font-mono">
                                        {Number(l.credit) > 0
                                          ? formatCurrency(Number(l.credit))
                                          : '-'}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/20">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    {editingJournal
                      ? `Edit Draft Jurnal (${editingJournal.entryNumber})`
                      : 'Voucher Jurnal Umum (Manual)'}
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Pastikan Total Debit dan Total Kredit seimbang sebelum disimpan.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Tanggal Jurnal *
                  </label>
                  <input
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Nomor Jurnal (Opsional)
                  </label>
                  <input
                    type="text"
                    value={entryNumber}
                    onChange={(e) => setEntryNumber(e.target.value)}
                    placeholder="Auto: JV-YYYYMM-XXXX"
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    No. Referensi / Bukti
                  </label>
                  <input
                    type="text"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="mis. INV-001 / KW-12"
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Keterangan / Deskripsi Transaksi *
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="mis. Pembayaran biaya listrik bulan Desember"
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl"
                />
              </div>

              {/* Mobile Line Cards */}
              <div className="md:hidden space-y-2.5">
                {lines.map((line, idx) => (
                  <div
                    key={line.key}
                    className="p-3 rounded-xl border border-border bg-muted/20 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-muted-foreground">
                        Baris #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => autoBalanceLine(line.key)}
                          className="px-2 py-0.5 text-[10px] font-bold bg-primary/10 text-primary rounded-md"
                        >
                          Auto Bal
                        </button>
                        {lines.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removeLine(line.key)}
                            className="p-1 text-destructive"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <select
                      value={line.accountId}
                      onChange={(e) => updateLine(line.key, { accountId: e.target.value })}
                      className="w-full px-2.5 py-2 bg-background border border-border rounded-lg text-xs"
                    >
                      <option value="">— Pilih Akun COA —</option>
                      {Object.entries(groupedAccounts).map(([groupName, groupItems]) =>
                        groupItems.length > 0 ? (
                          <optgroup key={groupName} label={groupName}>
                            {groupItems.map((acc) => (
                              <option key={acc.id} value={acc.id}>
                                {acc.code} - {acc.name}
                              </option>
                            ))}
                          </optgroup>
                        ) : null
                      )}
                    </select>

                    <input
                      type="text"
                      value={line.memo}
                      onChange={(e) => updateLine(line.key, { memo: e.target.value })}
                      placeholder="Memo baris..."
                      className="w-full px-2.5 py-2 bg-background border border-border rounded-lg text-xs"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-muted-foreground mb-0.5">
                          Debit (IDR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={line.debit}
                          onChange={(e) =>
                            updateLine(line.key, {
                              debit: e.target.value,
                              ...(Number(e.target.value) > 0 ? { credit: '0' } : {}),
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-right font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-muted-foreground mb-0.5">
                          Kredit (IDR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={line.credit}
                          onChange={(e) =>
                            updateLine(line.key, {
                              credit: e.target.value,
                              ...(Number(e.target.value) > 0 ? { debit: '0' } : {}),
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-right font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setLines((prev) => [...prev, makeEmptyLine()])}
                  className="w-full py-2 rounded-xl border border-dashed border-primary/40 text-primary font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Baris Akun
                </button>
              </div>

              {/* Desktop Lines Table */}
              <div className="hidden md:block border border-border rounded-2xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-muted/40 border-b border-border text-[11px] text-muted-foreground uppercase">
                      <th className="py-2.5 px-3 w-[35%]">Akun COA *</th>
                      <th className="py-2.5 px-3 w-[21%]">Memo Baris</th>
                      <th className="py-2.5 px-3 w-[17%] text-right">Debit (IDR)</th>
                      <th className="py-2.5 px-3 w-[17%] text-right">Kredit (IDR)</th>
                      <th className="py-2.5 px-3 w-[10%] text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {lines.map((line) => (
                      <tr key={line.key} className="hover:bg-muted/20">
                        <td className="p-2">
                          <select
                            value={line.accountId}
                            onChange={(e) => updateLine(line.key, { accountId: e.target.value })}
                            className="w-full px-2.5 py-2 bg-background border border-border rounded-lg text-xs"
                          >
                            <option value="">— Pilih Akun COA —</option>
                            {Object.entries(groupedAccounts).map(([groupName, groupItems]) =>
                              groupItems.length > 0 ? (
                                <optgroup key={groupName} label={groupName}>
                                  {groupItems.map((acc) => (
                                    <option key={acc.id} value={acc.id}>
                                      {acc.code} - {acc.name}
                                    </option>
                                  ))}
                                </optgroup>
                              ) : null
                            )}
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={line.memo}
                            onChange={(e) => updateLine(line.key, { memo: e.target.value })}
                            placeholder="Catatan baris..."
                            className="w-full px-2.5 py-2 bg-background border border-border rounded-lg text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={0}
                            value={line.debit}
                            onChange={(e) =>
                              updateLine(line.key, {
                                debit: e.target.value,
                                ...(Number(e.target.value) > 0 ? { credit: '0' } : {}),
                              })
                            }
                            className="w-full px-2.5 py-2 bg-background border border-border rounded-lg text-right font-mono text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={0}
                            value={line.credit}
                            onChange={(e) =>
                              updateLine(line.key, {
                                credit: e.target.value,
                                ...(Number(e.target.value) > 0 ? { debit: '0' } : {}),
                              })
                            }
                            className="w-full px-2.5 py-2 bg-background border border-border rounded-lg text-right font-mono text-xs"
                          />
                        </td>
                        <td className="p-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => autoBalanceLine(line.key)}
                            title="Isi otomatis selisih balance pada baris ini"
                            className="px-2 py-1 text-[10px] font-bold bg-primary/10 text-primary hover:bg-primary/20 rounded-md mr-1"
                          >
                            Bal
                          </button>
                          {lines.length > 2 && (
                            <button
                              type="button"
                              onClick={() => removeLine(line.key)}
                              title="Hapus baris"
                              className="p-1 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/30 border-t border-border font-bold">
                      <td colSpan={2} className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => setLines((prev) => [...prev, makeEmptyLine()])}
                          className="inline-flex items-center gap-1.5 text-primary hover:underline font-bold"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Tambah Baris Akun
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm">
                        {formatCurrency(totals.debit)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-sm">
                        {formatCurrency(totals.credit)}
                      </td>
                      <td className="py-3 px-3 text-right"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div
                className={`p-3.5 rounded-xl border flex items-center justify-between ${
                  totals.isBalanced
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                    : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-400'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {totals.isBalanced ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Jurnal Seimbang (Balance) — Siap Disimpan</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4" />
                      <span>
                        Jurnal Belum Seimbang (Selisih: {formatCurrency(Math.abs(totals.diff))})
                      </span>
                    </>
                  )}
                </div>
                <span className="font-mono text-[11px]">
                  Debit {formatCurrency(totals.debit)} | Kredit {formatCurrency(totals.credit)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-border bg-muted/10">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs rounded-xl border border-border hover:bg-muted font-medium"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving || !totals.isBalanced}
                onClick={() => handleSubmit('DRAFT')}
                className="px-4 py-2 text-xs rounded-xl border border-border bg-background hover:bg-muted font-semibold disabled:opacity-50"
              >
                Simpan Draft
              </button>
              <button
                type="button"
                disabled={saving || !totals.isBalanced}
                onClick={() => handleSubmit('POSTED')}
                className="px-5 py-2 text-xs rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold disabled:opacity-50 shadow-xs"
              >
                {saving ? 'Menyimpan...' : 'Simpan & Posting'}
              </button>
            </div>
          </div>
        </div>
      )}

      {detailJournal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/20">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-foreground font-mono">
                    {detailJournal.entryNumber}
                  </h3>
                  {statusBadge(detailJournal.status)}
                </div>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Tanggal: {detailJournal.entryDate.slice(0, 10)}
                  {detailJournal.createdBy?.fullName
                    ? ` • Dibuat oleh ${detailJournal.createdBy.fullName}`
                    : ''}
                </p>
              </div>
              <button
                onClick={() => setDetailJournal(null)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-muted/30 p-3.5 rounded-xl border border-border/60">
                <div>
                  <span className="text-muted-foreground block text-[11px]">Keterangan</span>
                  <span className="font-semibold text-foreground">{detailJournal.description}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[11px]">Referensi</span>
                  <span className="font-semibold text-foreground">
                    {detailJournal.reference || '-'}
                  </span>
                </div>
              </div>

              <div className="border border-border rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-muted/40 border-b border-border text-[11px] text-muted-foreground uppercase">
                      <th className="py-2.5 px-3">Akun COA</th>
                      <th className="py-2.5 px-3">Memo</th>
                      <th className="py-2.5 px-3 text-right">Debit</th>
                      <th className="py-2.5 px-3 text-right">Kredit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {detailJournal.lines.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2.5 px-3">
                          <span className="font-mono font-semibold">{l.account.code}</span>{' '}
                          <span>{l.account.name}</span>
                        </td>
                        <td className="py-2.5 px-3 text-muted-foreground">{l.memo || '-'}</td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {Number(l.debit) > 0 ? formatCurrency(Number(l.debit)) : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {Number(l.credit) > 0 ? formatCurrency(Number(l.credit)) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/30 border-t border-border font-bold">
                      <td colSpan={2} className="py-2.5 px-3 text-right">
                        Total
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {formatCurrency(Number(detailJournal.totalDebit))}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {formatCurrency(Number(detailJournal.totalCredit))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground font-bold hover:bg-primary/90"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Voucher
                </button>
                <button
                  type="button"
                  onClick={() => setDetailJournal(null)}
                  className="px-4 py-2 rounded-xl bg-muted hover:bg-muted/80 font-semibold"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
