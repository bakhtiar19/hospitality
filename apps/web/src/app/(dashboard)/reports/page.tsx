'use client';

import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Calendar,
  CreditCard,
  Download,
  FileSpreadsheet,
  Filter,
  Landmark,
  Printer,
  RefreshCw,
  Scale,
  Search,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../../../lib/api-client';
import { CoaAccount, fetchCoaList } from '../../../lib/accounting-api';
import { formatCurrency } from '../../../lib/utils';

type ReportId =
  | 'daily'
  | 'transaction'
  | 'reservations'
  | 'pnl'
  | 'general-ledger'
  | 'trial-balance'
  | 'balance-sheet'
  | 'cash-flow';

interface ReportNavItem {
  id: ReportId;
  label: string;
  category: 'Operasional' | 'Keuangan';
  icon: React.ComponentType<{ className?: string }>;
}

const REPORT_ITEMS: ReportNavItem[] = [
  { id: 'daily', label: 'Daily Manager', category: 'Operasional', icon: Calendar },
  { id: 'transaction', label: 'Transaction Type', category: 'Operasional', icon: CreditCard },
  { id: 'reservations', label: 'Daftar Reservasi', category: 'Operasional', icon: Users },
  { id: 'pnl', label: 'Laba Rugi (P&L)', category: 'Keuangan', icon: TrendingUp },
  { id: 'general-ledger', label: 'Buku Besar', category: 'Keuangan', icon: BookOpen },
  { id: 'trial-balance', label: 'Neraca Saldo', category: 'Keuangan', icon: Scale },
  { id: 'balance-sheet', label: 'Neraca', category: 'Keuangan', icon: Landmark },
  { id: 'cash-flow', label: 'Arus Kas', category: 'Keuangan', icon: Wallet },
];

const SOURCES = ['ALL', 'DIRECT', 'AGODA', 'BOOKING_COM', 'TRAVELOKA', 'TIKET_COM', 'EXPEDIA'];
const BOOKING_STATUSES = ['ALL', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', 'NO_SHOW'];
const PAYMENT_METHODS = ['ALL', 'CASH', 'BANK_TRANSFER', 'EDC_CARD', 'QRIS', 'OTA_VIRTUAL_CARD'];

export default function ReportsPage() {
  const [activeReport, setActiveReport] = useState<ReportId>('daily');
  const [coaList, setCoaList] = useState<CoaAccount[]>([]);

  // Shared Date / Range Filters
  const [singleDate, setSingleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Operational Filters
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [roomTypeFilter, setRoomTypeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Accounting Filters
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [includeZero, setIncludeZero] = useState(false);
  const [includeDraft, setIncludeDraft] = useState(false);

  // Data State
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetchCoaList()
      .then((rows) => setCoaList(rows || []))
      .catch(() => {});
  }, []);

  const applyPreset = (preset: 'today' | 'week' | 'month' | 'lastMonth' | 'year') => {
    const now = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    if (preset === 'today') {
      const s = fmt(now);
      setStartDate(s);
      setEndDate(s);
      setSingleDate(s);
    } else if (preset === 'week') {
      const day = now.getDay() || 7;
      const start = new Date(now);
      start.setDate(now.getDate() - day + 1);
      setStartDate(fmt(start));
      setEndDate(fmt(now));
    } else if (preset === 'month') {
      setStartDate(fmt(new Date(now.getFullYear(), now.getMonth(), 1)));
      setEndDate(fmt(now));
    } else if (preset === 'lastMonth') {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      setStartDate(fmt(first));
      setEndDate(fmt(last));
    } else if (preset === 'year') {
      setStartDate(`${now.getFullYear()}-01-01`);
      setEndDate(fmt(now));
    }
  };

  const loadReport = async () => {
    setLoading(true);
    setErrorMsg(null);
    setData(null);
    try {
      let url = '';
      switch (activeReport) {
        case 'daily':
          url = `/reports/daily-manager?date=${singleDate}&source=${sourceFilter}`;
          break;
        case 'transaction':
          url = `/reports/transaction-type?date=${singleDate}&paymentMethod=${paymentMethodFilter}`;
          break;
        case 'reservations': {
          const qs = new URLSearchParams({
            startDate,
            endDate,
            status: statusFilter,
            source: sourceFilter,
            roomTypeId: roomTypeFilter,
          });
          if (searchQuery.trim()) qs.set('search', searchQuery.trim());
          url = `/reports/reservations?${qs.toString()}`;
          break;
        }
        case 'pnl':
          url = `/reports/profit-loss?startDate=${startDate}&endDate=${endDate}&includeZero=${includeZero}&includeDraft=${includeDraft}`;
          break;
        case 'general-ledger':
          url = `/reports/general-ledger?startDate=${startDate}&endDate=${endDate}&accountId=${accountFilter}&includeZero=${includeZero}&includeDraft=${includeDraft}`;
          break;
        case 'trial-balance':
          url = `/reports/trial-balance?startDate=${startDate}&endDate=${endDate}&includeZero=${includeZero}&includeDraft=${includeDraft}`;
          break;
        case 'balance-sheet':
          url = `/reports/balance-sheet?asOfDate=${singleDate}&includeZero=${includeZero}&includeDraft=${includeDraft}`;
          break;
        case 'cash-flow':
          url = `/reports/cash-flow?startDate=${startDate}&endDate=${endDate}&includeDraft=${includeDraft}`;
          break;
      }
      const res = await apiRequest<any>(url);
      setData(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memuat laporan.');
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [
    activeReport,
    singleDate,
    startDate,
    endDate,
    sourceFilter,
    paymentMethodFilter,
    statusFilter,
    roomTypeFilter,
    accountFilter,
    includeZero,
    includeDraft,
  ]);

  const activeMeta = REPORT_ITEMS.find((r) => r.id === activeReport)!;

  const formatMetric = (val: number, fmt: string) => {
    if (fmt === 'cur') return formatCurrency(val);
    if (fmt === 'pct') return `${val.toFixed(1)}%`;
    return Number(val || 0).toLocaleString('id-ID');
  };

  const dailyRows =
    activeReport === 'daily' && data?.thisDate
      ? [
          { label: 'Total Room', key: 'totalRoom', fmt: 'num' },
          { label: 'Out Of Order Room', key: 'outOfOrderRoom', fmt: 'num' },
          { label: 'Room Available', key: 'roomAvailable', fmt: 'num' },
          { label: 'Room Sold', key: 'roomSold', fmt: 'num' },
          { label: 'Occupancy', key: 'occupancy', fmt: 'pct' },
          { label: 'Number Bookings', key: 'numberBookings', fmt: 'num' },
          { label: 'Room Revenue Total', key: 'roomRevenueTotal', fmt: 'cur' },
          { label: 'Average Room Rate (ARR)', key: 'averageRoomRate', fmt: 'cur' },
          { label: 'RevPAR', key: 'revpar', fmt: 'cur' },
          { label: 'Extra Revenue', key: 'extraRevenue', fmt: 'cur' },
          { label: 'Taxes (PB1 & Service)', key: 'taxes', fmt: 'cur' },
          { label: 'Net Revenue Total', key: 'netRevenueTotal', fmt: 'cur', bold: true },
          { label: 'Arrival Room', key: 'arrivalRoom', fmt: 'num' },
          { label: 'Departure Room', key: 'departureRoom', fmt: 'num' },
          { label: 'Cancel Room', key: 'cancelRoom', fmt: 'num' },
          { label: 'Cancel Booking', key: 'cancelBooking', fmt: 'num' },
          { label: 'No Show', key: 'noShow', fmt: 'num' },
        ]
      : [];

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();
    let sheetData: any[] = [];

    if (activeReport === 'daily') {
      sheetData = dailyRows.map((r) => ({
        Description: r.label,
        'This Date': data.thisDate[r.key],
        MTD: data.mtd[r.key],
        YTD: data.ytd[r.key],
      }));
    } else if (activeReport === 'transaction') {
      sheetData = [
        { Type: 'Room Charges', 'This Date': data.thisDate.roomCharges, MTD: data.mtd.roomCharges, YTD: data.ytd.roomCharges },
        { Type: 'Extras', 'This Date': data.thisDate.extras, MTD: data.mtd.extras, YTD: data.ytd.extras },
        { Type: 'Taxes', 'This Date': data.thisDate.taxes, MTD: data.mtd.taxes, YTD: data.ytd.taxes },
        { Type: 'OTA Pay', 'This Date': data.thisDate.payments.otaPay, MTD: data.mtd.payments.otaPay, YTD: data.ytd.payments.otaPay },
        { Type: 'Cash', 'This Date': data.thisDate.payments.cash, MTD: data.mtd.payments.cash, YTD: data.ytd.payments.cash },
        { Type: 'Bank Transfer', 'This Date': data.thisDate.payments.bankTransfer, MTD: data.mtd.payments.bankTransfer, YTD: data.ytd.payments.bankTransfer },
        { Type: 'EDC Card', 'This Date': data.thisDate.payments.edcCard, MTD: data.mtd.payments.edcCard, YTD: data.ytd.payments.edcCard },
        { Type: 'QRIS', 'This Date': data.thisDate.payments.qris, MTD: data.mtd.payments.qris, YTD: data.ytd.payments.qris },
      ];
    } else if (activeReport === 'reservations') {
      sheetData = (data.rows || []).map((r: any) => ({
        Booking: r.bookingNumber,
        Tamu: r.guestName,
        Source: r.bookingSource,
        Status: r.status,
        Kamar: r.roomNumber,
        Tipe: r.roomType,
        CheckIn: r.checkInDate,
        CheckOut: r.checkOutDate,
        Malam: r.nights,
        Total: r.totalAmount,
        Terbayar: r.totalPaid,
        Sisa: r.balance,
      }));
    } else if (activeReport === 'pnl') {
      sheetData = [
        ...(data.revenueItems || []).map((i: any) => ({ Kelompok: 'REVENUE', Kode: i.code, Akun: i.name, Nominal: i.amount })),
        ...(data.expenseItems || []).map((i: any) => ({ Kelompok: 'EXPENSE', Kode: i.code, Akun: i.name, Nominal: i.amount })),
        { Kelompok: 'SUMMARY', Kode: '', Akun: 'NET PROFIT / LOSS', Nominal: data.netProfit },
      ];
    } else if (activeReport === 'general-ledger') {
      for (const acc of data.accounts || []) {
        for (const e of acc.entries || []) {
          sheetData.push({
            Kode: acc.code,
            Akun: acc.name,
            Tanggal: e.entryDate,
            NoJurnal: e.entryNumber,
            Keterangan: e.description,
            Debit: e.debit,
            Kredit: e.credit,
            Saldo: e.runningBalance,
          });
        }
      }
    } else if (activeReport === 'trial-balance') {
      sheetData = (data.rows || []).map((r: any) => ({
        Kode: r.code,
        Akun: r.name,
        AwalDebit: r.openingDebit,
        AwalKredit: r.openingCredit,
        MutasiDebit: r.mutationDebit,
        MutasiKredit: r.mutationCredit,
        AkhirDebit: r.endingDebit,
        AkhirKredit: r.endingCredit,
      }));
    } else if (activeReport === 'balance-sheet') {
      sheetData = [
        ...(data.assets || []).map((a: any) => ({ Kelompok: 'ASET', Kode: a.code, Akun: a.name, Saldo: a.balance })),
        ...(data.liabilities || []).map((l: any) => ({ Kelompok: 'LIABILITAS', Kode: l.code, Akun: l.name, Saldo: l.balance })),
        ...(data.equity || []).map((e: any) => ({ Kelompok: 'EKUITAS', Kode: e.code, Akun: e.name, Saldo: e.balance })),
        { Kelompok: 'EKUITAS', Kode: '-', Akun: 'Laba Periode Berjalan', Saldo: data.retainedEarnings },
      ];
    } else if (activeReport === 'cash-flow') {
      sheetData = (data.movements || []).map((m: any) => ({
        Tanggal: m.entryDate,
        NoJurnal: m.entryNumber,
        Akun: `${m.accountCode} - ${m.accountName}`,
        Keterangan: m.description,
        Masuk: m.inflow,
        Keluar: m.outflow,
      }));
    }

    if (sheetData.length === 0) {
      sheetData = [{ Info: 'Tidak ada data' }];
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetData), 'Report');
    XLSX.writeFile(wb, `${activeReport}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const usesRange = ['reservations', 'pnl', 'general-ledger', 'trial-balance', 'cash-flow'].includes(
    activeReport
  );

  return (
    <div className="space-y-4 max-w-7xl mx-auto pb-12">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <BarChart3 className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
          Reports Center
        </h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:text-emerald-400 border border-emerald-600/25 rounded-xl"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-card hover:bg-muted border border-border rounded-xl"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {/* Accurate-Style Layout: Report Directory + Main Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Directory (Desktop) & Horizontal Pills (Mobile) */}
        <aside className="lg:col-span-3 bg-card border border-border rounded-2xl p-3 shadow-xs space-y-4">
          {(['Operasional', 'Keuangan'] as const).map((cat) => (
            <div key={cat} className="space-y-1.5">
              <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Laporan {cat}
              </div>
              <div className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
                {REPORT_ITEMS.filter((r) => r.category === cat).map((item) => {
                  const Icon = item.icon;
                  const active = activeReport === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveReport(item.id)}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all text-left ${
                        active
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Right Main Report Area */}
        <div className="lg:col-span-9 space-y-4 min-w-0">
          {/* Accurate-Style Parameter / Filter Panel */}
          <div className="bg-card border border-border rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/60">
              <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                <Filter className="w-3.5 h-3.5 text-primary" />
                <span>{activeMeta.label}</span>
              </div>

              {usesRange && (
                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  {[
                    { k: 'today', l: 'Hari Ini' },
                    { k: 'week', l: 'Minggu Ini' },
                    { k: 'month', l: 'Bulan Ini' },
                    { k: 'lastMonth', l: 'Bulan Lalu' },
                    { k: 'year', l: 'Tahun Ini' },
                  ].map((p) => (
                    <button
                      key={p.k}
                      type="button"
                      onClick={() => applyPreset(p.k as any)}
                      className="px-2 py-1 rounded-lg bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground font-medium"
                    >
                      {p.l}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Dynamic Filter Controls */}
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              {usesRange ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">Dari</span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="px-2.5 py-1.5 bg-background border border-border rounded-xl"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">s/d</span>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="px-2.5 py-1.5 bg-background border border-border rounded-xl"
                    />
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">
                    {activeReport === 'balance-sheet' ? 'Per Tanggal' : 'Tanggal'}
                  </span>
                  <input
                    type="date"
                    value={singleDate}
                    onChange={(e) => setSingleDate(e.target.value)}
                    className="px-2.5 py-1.5 bg-background border border-border rounded-xl"
                  />
                </div>
              )}

              {(activeReport === 'daily' || activeReport === 'reservations') && (
                <select
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-background border border-border rounded-xl"
                >
                  {SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s === 'ALL' ? 'Semua Channel' : s}
                    </option>
                  ))}
                </select>
              )}

              {activeReport === 'transaction' && (
                <select
                  value={paymentMethodFilter}
                  onChange={(e) => setPaymentMethodFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-background border border-border rounded-xl"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m === 'ALL' ? 'Semua Metode Bayar' : m}
                    </option>
                  ))}
                </select>
              )}

              {activeReport === 'reservations' && (
                <>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-background border border-border rounded-xl"
                  >
                    {BOOKING_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st === 'ALL' ? 'Semua Status' : st}
                      </option>
                    ))}
                  </select>

                  <select
                    value={roomTypeFilter}
                    onChange={(e) => setRoomTypeFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-background border border-border rounded-xl"
                  >
                    <option value="ALL">Semua Tipe Kamar</option>
                    {(data?.roomTypes || []).map((rt: any) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.name}
                      </option>
                    ))}
                  </select>

                  <div className="relative flex-1 min-w-[160px]">
                    <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') loadReport();
                      }}
                      placeholder="Cari tamu / kode..."
                      className="w-full pl-8 pr-2.5 py-1.5 bg-background border border-border rounded-xl"
                    />
                  </div>
                </>
              )}

              {activeReport === 'general-ledger' && (
                <select
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-background border border-border rounded-xl max-w-xs"
                >
                  <option value="ALL">Semua Akun COA</option>
                  {coaList.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} - {a.name}
                    </option>
                  ))}
                </select>
              )}

              {['pnl', 'general-ledger', 'trial-balance', 'balance-sheet'].includes(
                activeReport
              ) && (
                <label className="flex items-center gap-1.5 cursor-pointer select-none px-1">
                  <input
                    type="checkbox"
                    checked={includeZero}
                    onChange={(e) => setIncludeZero(e.target.checked)}
                  />
                  <span>Tampilkan Saldo 0</span>
                </label>
              )}

              {['pnl', 'general-ledger', 'trial-balance', 'balance-sheet', 'cash-flow'].includes(
                activeReport
              ) && (
                <label className="flex items-center gap-1.5 cursor-pointer select-none px-1">
                  <input
                    type="checkbox"
                    checked={includeDraft}
                    onChange={(e) => setIncludeDraft(e.target.checked)}
                  />
                  <span>Sertakan Draft</span>
                </label>
              )}

              <button
                type="button"
                onClick={loadReport}
                className="ml-auto flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground font-bold rounded-xl"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Tampilkan
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-4 bg-destructive/10 border border-destructive/30 rounded-xl text-xs text-destructive flex items-center justify-between">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {errorMsg}
              </span>
              <button onClick={loadReport} className="underline font-semibold">
                Coba Lagi
              </button>
            </div>
          )}

          {loading ? (
            <div className="bg-card border border-border rounded-2xl p-12 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" />
              Memproses laporan...
            </div>
          ) : (
            <>
              {/* 1. DAILY MANAGER REPORT */}
              {activeReport === 'daily' && data?.thisDate && (
                <>
                  <div className="md:hidden space-y-2">
                    {dailyRows.map((row) => (
                      <div
                        key={row.key}
                        className={`bg-card border border-border rounded-xl p-3 space-y-1.5 ${
                          row.bold ? 'border-primary/40 bg-primary/5' : ''
                        }`}
                      >
                        <div className="text-xs font-bold">{row.label}</div>
                        <div className="grid grid-cols-3 gap-2 text-[11px]">
                          <div>
                            <span className="text-muted-foreground block">This Date</span>
                            <span className="font-mono font-bold">
                              {formatMetric(data.thisDate[row.key], row.fmt)}
                            </span>
                          </div>
                          <div>
                            <span className="text-muted-foreground block">MTD</span>
                            <span className="font-mono font-semibold">
                              {formatMetric(data.mtd[row.key], row.fmt)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-muted-foreground block">YTD</span>
                            <span className="font-mono font-semibold">
                              {formatMetric(data.ytd[row.key], row.fmt)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase">
                          <th className="py-3 px-4">Description</th>
                          <th className="py-3 px-4 text-right">This Date ({data.date})</th>
                          <th className="py-3 px-4 text-right">MTD</th>
                          <th className="py-3 px-4 text-right">YTD</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {dailyRows.map((row) => (
                          <tr
                            key={row.key}
                            className={`hover:bg-muted/30 ${row.bold ? 'bg-primary/5 font-bold' : ''}`}
                          >
                            <td className="py-2.5 px-4 font-semibold">{row.label}</td>
                            <td className="py-2.5 px-4 text-right font-mono">
                              {formatMetric(data.thisDate[row.key], row.fmt)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono">
                              {formatMetric(data.mtd[row.key], row.fmt)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono">
                              {formatMetric(data.ytd[row.key], row.fmt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* 2. TRANSACTION TYPE */}
              {activeReport === 'transaction' && data?.thisDate?.payments && (
                <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase">
                          <th className="py-3 px-4">Type</th>
                          <th className="py-3 px-4 text-right">This Date</th>
                          <th className="py-3 px-4 text-right">MTD</th>
                          <th className="py-3 px-4 text-right">YTD</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {[
                          { label: 'Room Charges', get: (p: any) => p?.roomCharges ?? 0 },
                          { label: 'Extras', get: (p: any) => p?.extras ?? 0 },
                          { label: 'Taxes', get: (p: any) => p?.taxes ?? 0 },
                          { label: 'OTA Pay', get: (p: any) => p?.payments?.otaPay ?? 0 },
                          { label: 'Cash', get: (p: any) => p?.payments?.cash ?? 0 },
                          { label: 'Bank Transfer', get: (p: any) => p?.payments?.bankTransfer ?? 0 },
                          { label: 'EDC Card', get: (p: any) => p?.payments?.edcCard ?? 0 },
                          { label: 'QRIS', get: (p: any) => p?.payments?.qris ?? 0 },
                          { label: 'Total Payments', get: (p: any) => p?.payments?.totalPayments ?? 0, bold: true },
                        ].map((r) => (
                          <tr
                            key={r.label}
                            className={`hover:bg-muted/30 ${r.bold ? 'bg-primary/5 font-bold' : ''}`}
                          >
                            <td className="py-2.5 px-4 font-semibold">{r.label}</td>
                            <td className="py-2.5 px-4 text-right font-mono">
                              {formatCurrency(r.get(data.thisDate))}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono">
                              {formatCurrency(r.get(data.mtd))}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono">
                              {formatCurrency(r.get(data.ytd))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 3. RESERVATIONS REPORT */}
              {activeReport === 'reservations' && data?.rows && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 bg-card border border-border rounded-xl">
                      <div className="text-[11px] text-muted-foreground">Total Booking</div>
                      <div className="text-lg font-black font-mono">{data.summary.totalBookings}</div>
                    </div>
                    <div className="p-3.5 bg-card border border-border rounded-xl">
                      <div className="text-[11px] text-muted-foreground">Total Malam</div>
                      <div className="text-lg font-black font-mono">{data.summary.totalNights}</div>
                    </div>
                    <div className="p-3.5 bg-card border border-border rounded-xl">
                      <div className="text-[11px] text-muted-foreground">Total Nilai</div>
                      <div className="text-lg font-black font-mono text-primary">
                        {formatCurrency(data.summary.totalRevenue)}
                      </div>
                    </div>
                    <div className="p-3.5 bg-card border border-border rounded-xl">
                      <div className="text-[11px] text-muted-foreground">Sisa Tagihan</div>
                      <div className="text-lg font-black font-mono text-amber-600">
                        {formatCurrency(data.summary.totalBalance)}
                      </div>
                    </div>
                  </div>

                  <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase">
                            <th className="py-3 px-4">Booking</th>
                            <th className="py-3 px-4">Tamu</th>
                            <th className="py-3 px-4">Kamar</th>
                            <th className="py-3 px-4">Check-In / Out</th>
                            <th className="py-3 px-4">Source</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {data.rows.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-muted-foreground">
                                Tidak ada data reservasi pada filter ini.
                              </td>
                            </tr>
                          ) : (
                            data.rows.map((r: any) => (
                              <tr key={r.id} className="hover:bg-muted/30">
                                <td className="py-2.5 px-4 font-mono font-bold">{r.bookingNumber}</td>
                                <td className="py-2.5 px-4 font-semibold">{r.guestName}</td>
                                <td className="py-2.5 px-4">
                                  {r.roomNumber} <span className="text-muted-foreground">({r.roomType})</span>
                                </td>
                                <td className="py-2.5 px-4 font-mono text-[11px]">
                                  {r.checkInDate} → {r.checkOutDate} ({r.nights}m)
                                </td>
                                <td className="py-2.5 px-4">{r.bookingSource}</td>
                                <td className="py-2.5 px-4">
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted">
                                    {r.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono font-semibold">
                                  {formatCurrency(r.totalAmount)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. PROFIT & LOSS */}
              {activeReport === 'pnl' && data?.revenueItems && (
                <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase">
                        <th className="py-3 px-4">Kode</th>
                        <th className="py-3 px-4">Akun</th>
                        <th className="py-3 px-4 text-right">Nominal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      <tr className="bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-400">
                        <td colSpan={2} className="py-2.5 px-4">A. REVENUE</td>
                        <td className="py-2.5 px-4 text-right font-mono">
                          {formatCurrency(data.totalRevenue)}
                        </td>
                      </tr>
                      {data.revenueItems.map((i: any) => (
                        <tr key={i.id} className="hover:bg-muted/30">
                          <td className="py-2 px-4 font-mono text-muted-foreground">{i.code}</td>
                          <td className="py-2 px-4 font-semibold">{i.name}</td>
                          <td className="py-2 px-4 text-right font-mono">{formatCurrency(i.amount)}</td>
                        </tr>
                      ))}
                      <tr className="bg-rose-500/10 font-bold text-rose-700 dark:text-rose-400">
                        <td colSpan={2} className="py-2.5 px-4">B. EXPENSE / COST</td>
                        <td className="py-2.5 px-4 text-right font-mono">
                          {formatCurrency(data.totalExpense)}
                        </td>
                      </tr>
                      {data.expenseItems.map((i: any) => (
                        <tr key={i.id} className="hover:bg-muted/30">
                          <td className="py-2 px-4 font-mono text-muted-foreground">{i.code}</td>
                          <td className="py-2 px-4 font-semibold">{i.name}</td>
                          <td className="py-2 px-4 text-right font-mono">{formatCurrency(i.amount)}</td>
                        </tr>
                      ))}
                      <tr className="bg-primary/10 font-bold text-sm">
                        <td colSpan={2} className="py-3 px-4">
                          C. PROFIT / LOSS (% GOP: {data.gopPercent}%)
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {formatCurrency(data.netProfit)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {/* 5. GENERAL LEDGER (BUKU BESAR) */}
              {activeReport === 'general-ledger' && data?.accounts && (
                <div className="space-y-4">
                  {data.accounts.length === 0 ? (
                    <div className="bg-card border border-border rounded-2xl p-8 text-center text-xs text-muted-foreground">
                      Tidak ada mutasi buku besar pada periode/filter ini.
                    </div>
                  ) : (
                    data.accounts.map((acc: any) => (
                      <div
                        key={acc.id}
                        className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden"
                      >
                        <div className="px-4 py-3 bg-muted/40 border-b border-border flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="font-bold">
                            <span className="font-mono text-primary mr-2">{acc.code}</span>
                            {acc.name}
                          </div>
                          <div className="font-mono text-[11px] flex items-center gap-3">
                            <span>Awal: {formatCurrency(acc.openingBalance)}</span>
                            <span className="font-bold text-foreground">
                              Akhir: {formatCurrency(acc.endingBalance)}
                            </span>
                          </div>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-border text-[11px] text-muted-foreground uppercase">
                                <th className="py-2 px-4">Tanggal</th>
                                <th className="py-2 px-4">No. Jurnal</th>
                                <th className="py-2 px-4">Keterangan</th>
                                <th className="py-2 px-4 text-right">Debit</th>
                                <th className="py-2 px-4 text-right">Kredit</th>
                                <th className="py-2 px-4 text-right">Saldo</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {acc.entries.length === 0 ? (
                                <tr>
                                  <td colSpan={6} className="py-3 px-4 text-center text-muted-foreground">
                                    Tidak ada mutasi pada periode ini.
                                  </td>
                                </tr>
                              ) : (
                                acc.entries.map((e: any) => (
                                  <tr key={e.id} className="hover:bg-muted/20">
                                    <td className="py-2 px-4 font-mono">{e.entryDate}</td>
                                    <td className="py-2 px-4 font-mono font-semibold">{e.entryNumber}</td>
                                    <td className="py-2 px-4">{e.memo || e.description}</td>
                                    <td className="py-2 px-4 text-right font-mono">
                                      {e.debit > 0 ? formatCurrency(e.debit) : '-'}
                                    </td>
                                    <td className="py-2 px-4 text-right font-mono">
                                      {e.credit > 0 ? formatCurrency(e.credit) : '-'}
                                    </td>
                                    <td className="py-2 px-4 text-right font-mono font-semibold">
                                      {formatCurrency(e.runningBalance)}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 6. TRIAL BALANCE (NERACA SALDO) */}
              {activeReport === 'trial-balance' && data?.rows && (
                <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase">
                          <th className="py-3 px-3">Kode</th>
                          <th className="py-3 px-3">Akun</th>
                          <th className="py-3 px-3 text-right">Awal (D)</th>
                          <th className="py-3 px-3 text-right">Awal (K)</th>
                          <th className="py-3 px-3 text-right">Mutasi (D)</th>
                          <th className="py-3 px-3 text-right">Mutasi (K)</th>
                          <th className="py-3 px-3 text-right">Akhir (D)</th>
                          <th className="py-3 px-3 text-right">Akhir (K)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {data.rows.map((r: any) => (
                          <tr key={r.id} className="hover:bg-muted/30">
                            <td className="py-2 px-3 font-mono">{r.code}</td>
                            <td className="py-2 px-3 font-semibold">{r.name}</td>
                            <td className="py-2 px-3 text-right font-mono">{formatCurrency(r.openingDebit)}</td>
                            <td className="py-2 px-3 text-right font-mono">{formatCurrency(r.openingCredit)}</td>
                            <td className="py-2 px-3 text-right font-mono">{formatCurrency(r.mutationDebit)}</td>
                            <td className="py-2 px-3 text-right font-mono">{formatCurrency(r.mutationCredit)}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold">{formatCurrency(r.endingDebit)}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold">{formatCurrency(r.endingCredit)}</td>
                          </tr>
                        ))}
                      </tbody>
                      {data.totals && (
                        <tfoot>
                          <tr className="bg-primary/10 border-t border-border font-bold">
                            <td colSpan={2} className="py-2.5 px-3">TOTAL</td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(data.totals.openingDebit)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(data.totals.openingCredit)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(data.totals.mutationDebit)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(data.totals.mutationCredit)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(data.totals.endingDebit)}</td>
                            <td className="py-2.5 px-3 text-right font-mono">{formatCurrency(data.totals.endingCredit)}</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              )}

              {/* 7. BALANCE SHEET (NERACA) */}
              {activeReport === 'balance-sheet' && data?.assets && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
                    <div className="px-4 py-3 bg-sky-500/10 font-bold text-xs text-sky-700 dark:text-sky-400 flex justify-between">
                      <span>ASET</span>
                      <span className="font-mono">{formatCurrency(data.totalAssets)}</span>
                    </div>
                    <table className="w-full text-xs">
                      <tbody className="divide-y divide-border">
                        {data.assets.map((a: any) => (
                          <tr key={a.id}>
                            <td className="py-2 px-4 font-mono text-muted-foreground w-24">{a.code}</td>
                            <td className="py-2 px-4 font-semibold">{a.name}</td>
                            <td className="py-2 px-4 text-right font-mono">{formatCurrency(a.balance)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
                    <div className="px-4 py-3 bg-amber-500/10 font-bold text-xs text-amber-700 dark:text-amber-400 flex justify-between">
                      <span>LIABILITAS & EKUITAS</span>
                      <span className="font-mono">{formatCurrency(data.totalLiabilitiesAndEquity)}</span>
                    </div>
                    <table className="w-full text-xs">
                      <tbody className="divide-y divide-border">
                        {data.liabilities.map((l: any) => (
                          <tr key={l.id}>
                            <td className="py-2 px-4 font-mono text-muted-foreground w-24">{l.code}</td>
                            <td className="py-2 px-4 font-semibold">{l.name}</td>
                            <td className="py-2 px-4 text-right font-mono">{formatCurrency(l.balance)}</td>
                          </tr>
                        ))}
                        {data.equity.map((e: any) => (
                          <tr key={e.id}>
                            <td className="py-2 px-4 font-mono text-muted-foreground w-24">{e.code}</td>
                            <td className="py-2 px-4 font-semibold">{e.name}</td>
                            <td className="py-2 px-4 text-right font-mono">{formatCurrency(e.balance)}</td>
                          </tr>
                        ))}
                        <tr className="bg-primary/5 font-bold">
                          <td className="py-2 px-4 font-mono">-</td>
                          <td className="py-2 px-4">Laba Periode Berjalan</td>
                          <td className="py-2 px-4 text-right font-mono">{formatCurrency(data.retainedEarnings)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 8. CASH FLOW (ARUS KAS) */}
              {activeReport === 'cash-flow' && data?.accounts && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3.5 bg-card border border-border rounded-xl">
                      <div className="text-[11px] text-muted-foreground">Saldo Awal Kas</div>
                      <div className="text-lg font-black font-mono">{formatCurrency(data.openingCash)}</div>
                    </div>
                    <div className="p-3.5 bg-card border border-border rounded-xl">
                      <div className="text-[11px] text-muted-foreground">Kas Masuk</div>
                      <div className="text-lg font-black font-mono text-emerald-600">{formatCurrency(data.totalInflow)}</div>
                    </div>
                    <div className="p-3.5 bg-card border border-border rounded-xl">
                      <div className="text-[11px] text-muted-foreground">Kas Keluar</div>
                      <div className="text-lg font-black font-mono text-rose-600">{formatCurrency(data.totalOutflow)}</div>
                    </div>
                    <div className="p-3.5 bg-card border border-border rounded-xl">
                      <div className="text-[11px] text-muted-foreground">Saldo Akhir Kas</div>
                      <div className="text-lg font-black font-mono text-primary">{formatCurrency(data.endingCash)}</div>
                    </div>
                  </div>

                  <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground uppercase">
                            <th className="py-3 px-4">Tanggal</th>
                            <th className="py-3 px-4">No. Jurnal</th>
                            <th className="py-3 px-4">Akun Kas/Bank</th>
                            <th className="py-3 px-4">Keterangan</th>
                            <th className="py-3 px-4 text-right">Masuk</th>
                            <th className="py-3 px-4 text-right">Keluar</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {data.movements.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-muted-foreground">
                                Tidak ada mutasi kas/bank pada periode ini.
                              </td>
                            </tr>
                          ) : (
                            data.movements.map((m: any) => (
                              <tr key={m.id} className="hover:bg-muted/30">
                                <td className="py-2.5 px-4 font-mono">{m.entryDate}</td>
                                <td className="py-2.5 px-4 font-mono font-semibold">{m.entryNumber}</td>
                                <td className="py-2.5 px-4">{m.accountCode} - {m.accountName}</td>
                                <td className="py-2.5 px-4">{m.description}</td>
                                <td className="py-2.5 px-4 text-right font-mono text-emerald-600">
                                  {m.inflow > 0 ? formatCurrency(m.inflow) : '-'}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono text-rose-600">
                                  {m.outflow > 0 ? formatCurrency(m.outflow) : '-'}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
