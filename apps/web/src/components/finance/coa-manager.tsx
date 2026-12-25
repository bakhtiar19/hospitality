'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  FolderPlus,
  FolderTree,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  COA_ACCOUNT_TYPE_OPTIONS,
  CoaAccount,
  CoaAccountType,
  ImportCoaItem,
  NormalBalance,
  createCoa,
  deleteCoa,
  deriveNormalBalance,
  fetchCoaList,
  getAccountTypeLabel,
  importCoa,
  updateCoa,
} from '../../lib/accounting-api';
import { formatCurrency } from '../../lib/utils';

interface CoaManagerProps {
  onNotify: (msg: string) => void;
  onCoaChanged?: () => void;
}

interface ParsedImportRow {
  rowNum: number;
  item: ImportCoaItem;
  error?: string;
}

type CoaGroup = 'ALL' | 'Aset' | 'Liabilitas' | 'Ekuitas' | 'Pendapatan' | 'Beban';
type AccountCategory = Exclude<CoaGroup, 'ALL'>;

const VALID_ACCOUNT_TYPES = new Set<string>(COA_ACCOUNT_TYPE_OPTIONS.map((o) => o.value));

const TYPE_ALIASES: Record<string, CoaAccountType> = {
  CASH_BANK: 'CASH_BANK',
  'KAS & BANK': 'CASH_BANK',
  KAS: 'CASH_BANK',
  BANK: 'CASH_BANK',
  ACCOUNTS_RECEIVABLE: 'ACCOUNTS_RECEIVABLE',
  'PIUTANG USAHA': 'ACCOUNTS_RECEIVABLE',
  PIUTANG: 'ACCOUNTS_RECEIVABLE',
  INVENTORY: 'INVENTORY',
  PERSEDIAAN: 'INVENTORY',
  OTHER_CURRENT_ASSET: 'OTHER_CURRENT_ASSET',
  'ASET LANCAR LAINNYA': 'OTHER_CURRENT_ASSET',
  FIXED_ASSET: 'FIXED_ASSET',
  'ASET TETAP': 'FIXED_ASSET',
  ACCUMULATED_DEPRECIATION: 'ACCUMULATED_DEPRECIATION',
  'AKUMULASI PENYUSUTAN': 'ACCUMULATED_DEPRECIATION',
  OTHER_ASSET: 'OTHER_ASSET',
  'ASET LAINNYA': 'OTHER_ASSET',
  ACCOUNTS_PAYABLE: 'ACCOUNTS_PAYABLE',
  'UTANG USAHA': 'ACCOUNTS_PAYABLE',
  HUTANG: 'ACCOUNTS_PAYABLE',
  OTHER_CURRENT_LIABILITY: 'OTHER_CURRENT_LIABILITY',
  'LIABILITAS JANGKA PENDEK': 'OTHER_CURRENT_LIABILITY',
  LONG_TERM_LIABILITY: 'LONG_TERM_LIABILITY',
  'LIABILITAS JANGKA PANJANG': 'LONG_TERM_LIABILITY',
  EQUITY: 'EQUITY',
  MODAL: 'EQUITY',
  EKUITAS: 'EQUITY',
  REVENUE: 'REVENUE',
  PENDAPATAN: 'REVENUE',
  'PENDAPATAN USAHA': 'REVENUE',
  OTHER_INCOME: 'OTHER_INCOME',
  'PENDAPATAN LAINNYA': 'OTHER_INCOME',
  COGS: 'COGS',
  HPP: 'COGS',
  EXPENSE: 'EXPENSE',
  BEBAN: 'EXPENSE',
  'BEBAN OPERASIONAL': 'EXPENSE',
  OTHER_EXPENSE: 'OTHER_EXPENSE',
  'BEBAN LAINNYA': 'OTHER_EXPENSE',
};

const CATEGORIES: AccountCategory[] = ['Aset', 'Liabilitas', 'Ekuitas', 'Pendapatan', 'Beban'];

function getGroupFromType(type: CoaAccountType): AccountCategory {
  return COA_ACCOUNT_TYPE_OPTIONS.find((o) => o.value === type)?.group || 'Aset';
}

function getGroupBadgeStyle(group: AccountCategory): string {
  switch (group) {
    case 'Aset':
      return 'bg-sky-500/10 text-sky-600 border-sky-500/20';
    case 'Liabilitas':
      return 'bg-amber-500/10 text-amber-600 border-amber-500/20';
    case 'Ekuitas':
      return 'bg-violet-500/10 text-violet-600 border-violet-500/20';
    case 'Pendapatan':
      return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20';
    case 'Beban':
      return 'bg-rose-500/10 text-rose-600 border-rose-500/20';
  }
}

export function CoaManager({ onNotify, onCoaChanged }: CoaManagerProps) {
  const [accounts, setAccounts] = useState<CoaAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [collapsedParents, setCollapsedParents] = useState<Record<string, boolean>>({});

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<CoaGroup>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [showInactive, setShowInactive] = useState(true);

  // Interactive Slide-Over Drawer State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingCoa, setEditingCoa] = useState<CoaAccount | null>(null);
  const [saving, setSaving] = useState(false);
  const [formCategory, setFormCategory] = useState<AccountCategory>('Aset');
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<CoaAccountType>('CASH_BANK');
  const [formNormalBalance, setFormNormalBalance] = useState<NormalBalance>('DEBIT');
  const [formParentId, setFormParentId] = useState<string>('');
  const [formOpeningBalance, setFormOpeningBalance] = useState<string>('0');
  const [formOpeningDate, setFormOpeningDate] = useState<string>('');
  const [formDescription, setFormDescription] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);

  // Excel Import Modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>([]);
  const [importMode, setImportMode] = useState<'UPSERT' | 'SKIP_EXISTING'>('UPSERT');
  const [importing, setImporting] = useState(false);
  const [importFileName, setImportFileName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAccounts = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchCoaList();
      setAccounts(data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memuat daftar akun COA.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, []);

  const groupCounts = useMemo(() => {
    const counts: Record<CoaGroup, number> = {
      ALL: accounts.length,
      Aset: 0,
      Liabilitas: 0,
      Ekuitas: 0,
      Pendapatan: 0,
      Beban: 0,
    };
    for (const acc of accounts) {
      counts[getGroupFromType(acc.accountType)] += 1;
    }
    return counts;
  }, [accounts]);

  // Build hierarchical display list with depth
  const treeRows = useMemo(() => {
    const isFiltering =
      searchQuery.trim().length > 0 || groupFilter !== 'ALL' || typeFilter !== 'ALL';

    const matchesFilter = (acc: CoaAccount) => {
      if (!showInactive && !acc.isActive) return false;
      if (groupFilter !== 'ALL' && getGroupFromType(acc.accountType) !== groupFilter) return false;
      if (typeFilter !== 'ALL' && acc.accountType !== typeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          acc.code.toLowerCase().includes(q) ||
          acc.name.toLowerCase().includes(q) ||
          (acc.description || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    };

    if (isFiltering) {
      return accounts.filter(matchesFilter).map((acc) => ({
        account: acc,
        depth: acc.parentId ? 1 : 0,
        hasChildren: accounts.some((c) => c.parentId === acc.id),
      }));
    }

    const byParent = new Map<string | null, CoaAccount[]>();
    for (const acc of accounts) {
      if (!showInactive && !acc.isActive) continue;
      const pid = acc.parentId ?? null;
      const list = byParent.get(pid) || [];
      list.push(acc);
      byParent.set(pid, list);
    }

    const result: Array<{ account: CoaAccount; depth: number; hasChildren: boolean }> = [];
    const visited = new Set<string>();

    const walk = (parentId: string | null, depth: number) => {
      const children = byParent.get(parentId) || [];
      for (const acc of children) {
        if (visited.has(acc.id)) continue;
        visited.add(acc.id);
        const childList = byParent.get(acc.id) || [];
        result.push({ account: acc, depth, hasChildren: childList.length > 0 });
        if (!collapsedParents[acc.id]) {
          walk(acc.id, Math.min(depth + 1, 3));
        }
      }
    };

    walk(null, 0);
    // Append any orphans whose parent was filtered out
    for (const acc of accounts) {
      if (!showInactive && !acc.isActive) continue;
      if (!visited.has(acc.id)) {
        result.push({ account: acc, depth: 0, hasChildren: false });
      }
    }
    return result;
  }, [accounts, showInactive, groupFilter, typeFilter, searchQuery, collapsedParents]);

  const categorySubTypes = useMemo(
    () => COA_ACCOUNT_TYPE_OPTIONS.filter((o) => o.group === formCategory),
    [formCategory]
  );

  const handleCategoryPick = (cat: AccountCategory) => {
    setFormCategory(cat);
    const firstOpt = COA_ACCOUNT_TYPE_OPTIONS.find((o) => o.group === cat);
    if (firstOpt) {
      setFormType(firstOpt.value);
      setFormNormalBalance(firstOpt.defaultNormalBalance);
    }
  };

  const openCreateDrawer = (parent?: CoaAccount) => {
    setEditingCoa(null);
    if (parent) {
      const existingSubs = accounts.filter((a) => a.parentId === parent.id);
      const suggestedCode = `${parent.code}.${String(existingSubs.length + 1).padStart(2, '0')}`;
      setFormCode(suggestedCode);
      setFormName('');
      setFormCategory(getGroupFromType(parent.accountType));
      setFormType(parent.accountType);
      setFormNormalBalance(parent.normalBalance);
      setFormParentId(parent.id);
    } else {
      setFormCode('');
      setFormName('');
      setFormCategory('Aset');
      setFormType('CASH_BANK');
      setFormNormalBalance('DEBIT');
      setFormParentId('');
    }
    setFormOpeningBalance('0');
    setFormOpeningDate('');
    setFormDescription('');
    setFormIsActive(true);
    setDrawerOpen(true);
  };

  const openEditDrawer = (acc: CoaAccount) => {
    setEditingCoa(acc);
    setFormCode(acc.code);
    setFormName(acc.name);
    setFormCategory(getGroupFromType(acc.accountType));
    setFormType(acc.accountType);
    setFormNormalBalance(acc.normalBalance);
    setFormParentId(acc.parentId || '');
    setFormOpeningBalance(String(acc.openingBalance ?? 0));
    setFormOpeningDate(acc.openingBalanceDate ? acc.openingBalanceDate.slice(0, 10) : '');
    setFormDescription(acc.description || '');
    setFormIsActive(acc.isActive);
    setDrawerOpen(true);
  };

  const handleTypeChange = (nextType: CoaAccountType) => {
    setFormType(nextType);
    setFormCategory(getGroupFromType(nextType));
    setFormNormalBalance(deriveNormalBalance(nextType));
  };

  const handleSaveCoa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !formName.trim()) {
      alert('Kode akun dan nama akun wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: formCode.trim(),
        name: formName.trim(),
        accountType: formType,
        normalBalance: formNormalBalance,
        parentId: formParentId || null,
        openingBalance: Number(formOpeningBalance || 0),
        openingBalanceDate: formOpeningDate || null,
        description: formDescription.trim() || null,
        isActive: formIsActive,
      };
      if (editingCoa) {
        await updateCoa(editingCoa.id, payload);
        onNotify(`Akun "${payload.code} - ${payload.name}" berhasil diperbarui.`);
      } else {
        await createCoa(payload);
        onNotify(`Akun "${payload.code} - ${payload.name}" berhasil ditambahkan.`);
      }
      setDrawerOpen(false);
      await loadAccounts();
      onCoaChanged?.();
    } catch (err: any) {
      alert(err?.message || 'Gagal menyimpan akun COA.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (acc: CoaAccount) => {
    try {
      await updateCoa(acc.id, { isActive: !acc.isActive });
      onNotify(`Akun "${acc.code}" ${!acc.isActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
      await loadAccounts();
      onCoaChanged?.();
    } catch (err: any) {
      alert(err?.message || 'Gagal mengubah status akun.');
    }
  };

  const handleDeleteCoa = async (acc: CoaAccount) => {
    if (!confirm(`Hapus permanen akun "${acc.code} - ${acc.name}"?`)) return;
    try {
      await deleteCoa(acc.id);
      onNotify(`Akun "${acc.code} - ${acc.name}" berhasil dihapus.`);
      await loadAccounts();
      onCoaChanged?.();
    } catch (err: any) {
      alert(err?.message || 'Gagal menghapus akun.');
    }
  };

  // Excel Template, Export & Import
  const handleDownloadTemplate = () => {
    const templateRows = [
      {
        code: '1100',
        name: 'Kas & Bank',
        accountType: 'CASH_BANK',
        normalBalance: 'DEBIT',
        parentCode: '',
        openingBalance: 0,
        description: 'Akun induk kas dan bank',
        isActive: 'TRUE',
      },
      {
        code: '1101',
        name: 'Kas Resepsionis',
        accountType: 'CASH_BANK',
        normalBalance: 'DEBIT',
        parentCode: '1100',
        openingBalance: 5000000,
        description: 'Kas tunai front office',
        isActive: 'TRUE',
      },
      {
        code: '4100',
        name: 'Pendapatan Kamar',
        accountType: 'REVENUE',
        normalBalance: 'CREDIT',
        parentCode: '',
        openingBalance: 0,
        description: 'Pendapatan sewa kamar hotel',
        isActive: 'TRUE',
      },
      {
        code: '5100',
        name: 'Beban Gaji & Tunjangan',
        accountType: 'EXPENSE',
        normalBalance: 'DEBIT',
        parentCode: '',
        openingBalance: 0,
        description: 'Beban operasional SDM',
        isActive: 'TRUE',
      },
    ];

    const guideRows = COA_ACCOUNT_TYPE_OPTIONS.map((opt) => ({
      accountType: opt.value,
      Keterangan: opt.label,
      Kelompok: opt.group,
      DefaultNormalBalance: opt.defaultNormalBalance,
    }));

    const wb = XLSX.utils.book_new();
    const wsTemplate = XLSX.utils.json_to_sheet(templateRows);
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    XLSX.utils.book_append_sheet(wb, wsTemplate, 'COA_Import');
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Referensi_Tipe_Akun');
    XLSX.writeFile(wb, 'Template_COA_Accurate_PMS.xlsx');
    onNotify('Template Excel COA berhasil diunduh.');
  };

  const handleExportCoa = () => {
    const rows = accounts.map((acc) => ({
      code: acc.code,
      name: acc.name,
      accountType: acc.accountType,
      normalBalance: acc.normalBalance,
      parentCode: acc.parent?.code || '',
      openingBalance: Number(acc.openingBalance || 0),
      description: acc.description || '',
      isActive: acc.isActive ? 'TRUE' : 'FALSE',
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'COA');
    XLSX.writeFile(wb, `Export_COA_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onNotify('Daftar COA berhasil diekspor ke Excel.');
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        alert('File Excel kosong / tidak memiliki sheet.');
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[firstSheet], {
        defval: '',
      });

      const parsed: ParsedImportRow[] = rawRows.map((row, idx) => {
        const normalized: Record<string, any> = {};
        Object.keys(row).forEach((k) => {
          normalized[k.trim().toLowerCase().replace(/\s+/g, '_')] = row[k];
        });

        const code = String(normalized.code ?? normalized.kode ?? normalized.kode_akun ?? '').trim();
        const name = String(normalized.name ?? normalized.nama ?? normalized.nama_akun ?? '').trim();
        const rawType = String(
          normalized.accounttype ??
            normalized.account_type ??
            normalized.tipe ??
            normalized.tipe_akun ??
            ''
        )
          .trim()
          .toUpperCase();
        const resolvedType =
          (VALID_ACCOUNT_TYPES.has(rawType) ? (rawType as CoaAccountType) : TYPE_ALIASES[rawType]) ||
          undefined;

        const rawNormal = String(
          normalized.normalbalance ?? normalized.normal_balance ?? normalized.saldo_normal ?? ''
        )
          .trim()
          .toUpperCase();
        const normalBalance: NormalBalance | undefined =
          rawNormal === 'DEBIT' || rawNormal === 'CREDIT'
            ? rawNormal
            : resolvedType
              ? deriveNormalBalance(resolvedType)
              : undefined;

        const parentCode = String(
          normalized.parentcode ??
            normalized.parent_code ??
            normalized.induk ??
            normalized.kode_induk ??
            ''
        ).trim();
        const openingBalance = Number(
          normalized.openingbalance ?? normalized.opening_balance ?? normalized.saldo_awal ?? 0
        );
        const description = String(normalized.description ?? normalized.keterangan ?? '').trim();
        const rawActive = String(
          normalized.isactive ?? normalized.is_active ?? normalized.aktif ?? 'TRUE'
        )
          .trim()
          .toUpperCase();
        const isActive = !['FALSE', '0', 'NO', 'TIDAK', 'NONAKTIF'].includes(rawActive);

        let error: string | undefined;
        if (!code) error = 'Kode akun kosong';
        else if (!name) error = 'Nama akun kosong';
        else if (!resolvedType) error = `Tipe akun "${rawType || '-'}" tidak valid`;
        else if (Number.isNaN(openingBalance)) error = 'Saldo awal harus berupa angka';

        return {
          rowNum: idx + 2,
          item: {
            code,
            name,
            accountType: (resolvedType || 'EXPENSE') as CoaAccountType,
            normalBalance,
            parentCode: parentCode || null,
            openingBalance: Number.isNaN(openingBalance) ? 0 : openingBalance,
            description: description || null,
            isActive,
          },
          error,
        };
      });

      setParsedRows(parsed);
      setImportModalOpen(true);
    } catch (err: any) {
      alert(err?.message || 'Gagal membaca file Excel.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const validImportRows = useMemo(() => parsedRows.filter((r) => !r.error), [parsedRows]);

  const handleConfirmImport = async () => {
    if (validImportRows.length === 0) {
      alert('Tidak ada baris valid untuk di-import.');
      return;
    }
    setImporting(true);
    try {
      const result = await importCoa(
        validImportRows.map((r) => r.item),
        importMode
      );
      const msg = `Import selesai: ${result.created} dibuat, ${result.updated} diperbarui, ${result.skipped} dilewati.${
        result.errors.length > 0 ? ` (${result.errors.length} peringatan)` : ''
      }`;
      onNotify(msg);
      setImportModalOpen(false);
      setParsedRows([]);
      await loadAccounts();
      onCoaChanged?.();
    } catch (err: any) {
      alert(err?.message || 'Gagal meng-import COA.');
    } finally {
      setImporting(false);
    }
  };

  const groupTabs: Array<{ key: CoaGroup; label: string }> = [
    { key: 'ALL', label: 'Semua Akun' },
    { key: 'Aset', label: 'Aset' },
    { key: 'Liabilitas', label: 'Liabilitas' },
    { key: 'Ekuitas', label: 'Ekuitas' },
    { key: 'Pendapatan', label: 'Pendapatan' },
    { key: 'Beban', label: 'Beban' },
  ];

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={handleFileSelected}
      />

      {/* Category Filter Pills */}
      {accounts.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {groupTabs.map((g) => {
            const active = groupFilter === g.key;
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => {
                  setGroupFilter(g.key);
                  setTypeFilter('ALL');
                }}
                className={`p-3 rounded-xl border text-left transition-all ${
                  active
                    ? 'bg-primary/5 border-primary shadow-xs ring-1 ring-primary/20'
                    : 'bg-card border-border hover:border-primary/40'
                }`}
              >
                <div className="text-[11px] font-medium text-muted-foreground">{g.label}</div>
                <div className="text-lg font-extrabold font-mono text-foreground mt-0.5">
                  {groupCounts[g.key]}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-card border border-border rounded-2xl p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode atau nama akun..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-background border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="ALL">Semua Sub-Tipe Akun</option>
            {COA_ACCOUNT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                [{opt.group}] {opt.label}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none px-2">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-border"
            />
            Tampilkan Non-Aktif
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-background hover:bg-muted border border-border rounded-xl transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Template Excel
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-400 border border-emerald-600/25 rounded-xl transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            Import Excel
          </button>

          {accounts.length > 0 && (
            <button
              type="button"
              onClick={handleExportCoa}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-background hover:bg-muted border border-border rounded-xl transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" />
              Export
            </button>
          )}

          <button
            type="button"
            onClick={() => openCreateDrawer()}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            Tambah Akun
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-xl text-xs text-destructive flex items-center justify-between">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            {errorMsg}
          </span>
          <button onClick={loadAccounts} className="underline font-semibold">
            Coba Lagi
          </button>
        </div>
      )}

      {loading ? (
        <div className="bg-card border border-border rounded-2xl p-14 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" />
          Memuat daftar Chart of Accounts...
        </div>
      ) : accounts.length === 0 ? (
        <div className="bg-card border border-dashed border-border rounded-2xl p-10 text-center space-y-6">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <FolderTree className="w-7 h-7" />
          </div>
          <div className="max-w-lg mx-auto space-y-1">
            <h3 className="text-base font-bold text-foreground">COA Masih Kosong</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto text-left">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="p-4 rounded-xl border border-border bg-background hover:border-primary/50 transition-all flex items-center gap-2 text-xs font-bold text-foreground"
            >
              <Download className="w-4 h-4 text-sky-600" />
              Template Excel
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/60 transition-all flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400"
            >
              <Upload className="w-4 h-4" />
              Import Excel
            </button>

            <button
              type="button"
              onClick={() => openCreateDrawer()}
              className="p-4 rounded-xl border border-primary/30 bg-primary/5 hover:border-primary/60 transition-all flex items-center gap-2 text-xs font-bold text-primary"
            >
              <Plus className="w-4 h-4" />
              Tambah Akun
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Card View */}
          <div className="md:hidden space-y-2.5">
            {treeRows.length === 0 ? (
              <div className="bg-card border border-border rounded-2xl p-8 text-center text-xs text-muted-foreground">
                Tidak ada akun yang sesuai dengan filter pencarian.
              </div>
            ) : (
              treeRows.map(({ account: acc, depth, hasChildren }) => {
                const group = getGroupFromType(acc.accountType);
                const isCollapsed = !!collapsedParents[acc.id];
                return (
                  <div
                    key={acc.id}
                    className={`bg-card border border-border rounded-2xl p-4 shadow-xs space-y-3 ${
                      !acc.isActive ? 'opacity-60' : ''
                    } ${depth > 0 ? 'ml-4 border-l-4 border-l-primary/40' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {hasChildren && (
                            <button
                              type="button"
                              onClick={() =>
                                setCollapsedParents((prev) => ({
                                  ...prev,
                                  [acc.id]: !prev[acc.id],
                                }))
                              }
                              className="p-0.5 rounded bg-muted text-muted-foreground"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <span className="font-mono font-bold text-xs text-primary">
                            {acc.code}
                          </span>
                          {hasChildren && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold">
                              Induk
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-sm text-foreground mt-0.5">
                          {acc.name}
                        </div>
                        {acc.description && (
                          <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                            {acc.description}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleActive(acc)}
                        className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${
                          acc.isActive ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            acc.isActive ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-[11px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${getGroupBadgeStyle(
                            group
                          )}`}
                        >
                          {group}
                        </span>
                        <span className="text-muted-foreground">
                          {getAccountTypeLabel(acc.accountType)}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                            acc.normalBalance === 'DEBIT'
                              ? 'bg-blue-500/10 text-blue-600'
                              : 'bg-purple-500/10 text-purple-600'
                          }`}
                        >
                          {acc.normalBalance}
                        </span>
                      </div>
                      <div className="font-mono font-bold text-foreground">
                        {formatCurrency(Number(acc.openingBalance || 0))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openCreateDrawer(acc)}
                        className="flex-1 py-1.5 px-2.5 rounded-xl bg-primary/10 text-primary font-semibold text-xs flex items-center justify-center gap-1"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        + Sub
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditDrawer(acc)}
                        className="flex-1 py-1.5 px-2.5 rounded-xl bg-muted hover:bg-muted/80 text-foreground font-semibold text-xs flex items-center justify-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Ubah
                      </button>
                      {(acc._count?.journalLines ?? 0) === 0 &&
                        (acc._count?.children ?? 0) === 0 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCoa(acc)}
                            className="py-1.5 px-3 rounded-xl bg-destructive/10 text-destructive font-semibold text-xs flex items-center justify-center"
                            title="Hapus Akun"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3.5 px-4">Kode Akun</th>
                  <th className="py-3.5 px-4">Nama Akun</th>
                  <th className="py-3.5 px-4">Kelompok & Tipe</th>
                  <th className="py-3.5 px-4 text-center">Normal</th>
                  <th className="py-3.5 px-4 text-right">Saldo Awal</th>
                  <th className="py-3.5 px-4 text-center">Aktif</th>
                  <th className="py-3.5 px-4 text-right">Aksi Grid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {treeRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-muted-foreground">
                      Tidak ada akun yang sesuai dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  treeRows.map(({ account: acc, depth, hasChildren }) => {
                    const group = getGroupFromType(acc.accountType);
                    const isCollapsed = !!collapsedParents[acc.id];
                    return (
                      <tr
                        key={acc.id}
                        className={`hover:bg-muted/30 transition-colors ${
                          !acc.isActive ? 'opacity-55' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-bold text-foreground whitespace-nowrap">
                          <div
                            className="flex items-center gap-1.5"
                            style={{ paddingLeft: `${depth * 18}px` }}
                          >
                            {hasChildren ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setCollapsedParents((prev) => ({
                                    ...prev,
                                    [acc.id]: !prev[acc.id],
                                  }))
                                }
                                className="p-0.5 rounded hover:bg-muted text-muted-foreground"
                                title={isCollapsed ? 'Expand sub-akun' : 'Collapse sub-akun'}
                              >
                                {isCollapsed ? (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            ) : depth > 0 ? (
                              <span className="text-muted-foreground text-[11px] pl-1">└</span>
                            ) : (
                              <span className="w-4" />
                            )}
                            <span>{acc.code}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-foreground flex items-center gap-2">
                            <span>{acc.name}</span>
                            {hasChildren && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold">
                                Induk
                              </span>
                            )}
                          </div>
                          {acc.description && (
                            <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                              {acc.description}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold border ${getGroupBadgeStyle(
                                group
                              )}`}
                            >
                              {group}
                            </span>
                            <span className="text-muted-foreground">
                              {getAccountTypeLabel(acc.accountType)}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              acc.normalBalance === 'DEBIT'
                                ? 'bg-blue-500/10 text-blue-600'
                                : 'bg-purple-500/10 text-purple-600'
                            }`}
                          >
                            {acc.normalBalance}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                          {formatCurrency(Number(acc.openingBalance || 0))}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleToggleActive(acc)}
                            title={acc.isActive ? 'Klik untuk nonaktifkan' : 'Klik untuk aktifkan'}
                            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                              acc.isActive ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                acc.isActive ? 'translate-x-4.5' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openCreateDrawer(acc)}
                              title="Tambah Sub-Akun di bawah akun ini"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-primary/10 text-primary font-semibold text-[11px] transition-colors"
                            >
                              <FolderPlus className="w-3.5 h-3.5" />
                              Sub
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditDrawer(acc)}
                              title="Ubah Akun"
                              className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {(acc._count?.journalLines ?? 0) === 0 &&
                              (acc._count?.children ?? 0) === 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCoa(acc)}
                                  title="Hapus Akun"
                                  className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
        </>
      )}

      {/* Interactive Slide-Over Drawer for Create / Edit COA */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
          <div className="bg-card border-l border-border shadow-2xl w-full max-w-lg h-full flex flex-col animate-in slide-in-from-right duration-200">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/20">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    {editingCoa
                      ? `Ubah Akun (${editingCoa.code})`
                      : formParentId
                        ? 'Tambah Sub-Akun Baru'
                        : 'Tambah Akun COA Baru'}
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Pilih kelompok akun, kode, dan saldo normal secara interaktif.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCoa}
              className="flex-1 overflow-y-auto p-6 space-y-5 text-xs"
            >
              {/* Live Account Preview */}
              <div className="p-4 rounded-2xl border border-border bg-muted/30 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Preview Akun di Grid
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-foreground truncate">
                    <span className="font-mono font-bold text-primary mr-2">
                      {formCode || '0000'}
                    </span>
                    {formName || 'Nama Akun Baru'}
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${getGroupBadgeStyle(
                        formCategory
                      )}`}
                    >
                      {formCategory}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        formNormalBalance === 'DEBIT'
                          ? 'bg-blue-500/10 text-blue-600'
                          : 'bg-purple-500/10 text-purple-600'
                      }`}
                    >
                      {formNormalBalance}
                    </span>
                  </div>
                </div>
              </div>

              {/* Visual 5-Category Picker */}
              <div>
                <label className="block font-semibold text-foreground mb-2">
                  1. Pilih Kelompok Akun *
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {CATEGORIES.map((cat) => {
                    const selected = formCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleCategoryPick(cat)}
                        className={`py-2 px-1 rounded-xl border text-[11px] font-bold transition-all ${
                          selected
                            ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                            : 'bg-background border-border text-muted-foreground hover:border-primary/50 hover:text-foreground'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sub-type & Normal Balance */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    2. Sub-Tipe (ala Accurate) *
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => handleTypeChange(e.target.value as CoaAccountType)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl"
                  >
                    {categorySubTypes.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Saldo Normal (Otomatis)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['DEBIT', 'CREDIT'] as NormalBalance[]).map((nb) => (
                      <button
                        key={nb}
                        type="button"
                        onClick={() => setFormNormalBalance(nb)}
                        className={`py-2 rounded-xl border font-bold text-[11px] transition-all ${
                          formNormalBalance === nb
                            ? 'bg-foreground text-background border-foreground'
                            : 'bg-background border-border text-muted-foreground'
                        }`}
                      >
                        {nb}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Code & Name */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">Kode Akun *</label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="mis. 1101"
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-foreground mb-1">Nama Akun *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="mis. Kas Resepsionis"
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl"
                  />
                </div>
              </div>

              {/* Parent Account */}
              <div>
                <label className="block font-semibold text-foreground mb-1">
                  Akun Induk (Opsional / Sub-Akun dari)
                </label>
                <select
                  value={formParentId}
                  onChange={(e) => setFormParentId(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl"
                >
                  <option value="">— Tidak ada (Akun Utama) —</option>
                  {accounts
                    .filter((a) => a.id !== editingCoa?.id)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} - {a.name}
                      </option>
                    ))}
                </select>
              </div>

              {/* Opening Balance */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Saldo Awal (IDR)
                  </label>
                  <input
                    type="number"
                    value={formOpeningBalance}
                    onChange={(e) => setFormOpeningBalance(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">
                    Tanggal Saldo Awal
                  </label>
                  <input
                    type="date"
                    value={formOpeningDate}
                    onChange={(e) => setFormOpeningDate(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">Keterangan</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Catatan fungsi akun ini..."
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                />
                <span className="font-medium text-foreground">Akun Aktif (dapat digunakan di jurnal)</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-border">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border hover:bg-muted font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-primary text-primary-foreground font-bold hover:bg-primary/90 disabled:opacity-50 shadow-xs"
                >
                  {saving ? 'Menyimpan...' : editingCoa ? 'Simpan Perubahan' : 'Simpan Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Preview Modal */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/20">
              <div>
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  Preview Import COA dari Excel
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  File: <span className="font-mono">{importFileName}</span> • {validImportRows.length}{' '}
                  baris valid dari {parsedRows.length} baris
                </p>
              </div>
              <button
                onClick={() => setImportModalOpen(false)}
                className="p-1 rounded-lg hover:bg-muted text-muted-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 bg-muted/30 border-b border-border flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-foreground">Jika kode akun sudah ada:</span>
                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as 'UPSERT' | 'SKIP_EXISTING')}
                  className="px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs"
                >
                  <option value="UPSERT">Update data akun yang ada</option>
                  <option value="SKIP_EXISTING">Lewati (pertahankan yang sudah ada)</option>
                </select>
              </div>
              <span className="text-[11px] text-muted-foreground">
                Baris dengan error tidak akan ikut di-import.
              </span>
            </div>

            <div className="flex-1 overflow-auto p-4">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-[11px] text-muted-foreground uppercase">
                    <th className="py-2 px-3">Baris</th>
                    <th className="py-2 px-3">Kode</th>
                    <th className="py-2 px-3">Nama Akun</th>
                    <th className="py-2 px-3">Tipe</th>
                    <th className="py-2 px-3">Induk</th>
                    <th className="py-2 px-3 text-right">Saldo Awal</th>
                    <th className="py-2 px-3">Validasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {parsedRows.map((row) => (
                    <tr key={row.rowNum} className={row.error ? 'bg-destructive/5' : ''}>
                      <td className="py-2 px-3 font-mono text-muted-foreground">{row.rowNum}</td>
                      <td className="py-2 px-3 font-mono font-semibold">
                        {row.item.code || '-'}
                      </td>
                      <td className="py-2 px-3">{row.item.name || '-'}</td>
                      <td className="py-2 px-3">{getAccountTypeLabel(row.item.accountType)}</td>
                      <td className="py-2 px-3 font-mono">{row.item.parentCode || '-'}</td>
                      <td className="py-2 px-3 text-right font-mono">
                        {formatCurrency(row.item.openingBalance || 0)}
                      </td>
                      <td className="py-2 px-3">
                        {row.error ? (
                          <span className="text-destructive font-semibold flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5" />
                            {row.error}
                          </span>
                        ) : (
                          <span className="text-emerald-600 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Valid
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-border">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 text-xs rounded-xl border border-border hover:bg-muted font-medium"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={importing || validImportRows.length === 0}
                onClick={handleConfirmImport}
                className="px-4 py-2 text-xs rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50"
              >
                {importing
                  ? 'Meng-import...'
                  : `Import ${validImportRows.length} Akun Valid`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
