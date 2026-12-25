import { apiRequest } from './api-client';

export type CoaAccountType =
  | 'CASH_BANK'
  | 'ACCOUNTS_RECEIVABLE'
  | 'INVENTORY'
  | 'OTHER_CURRENT_ASSET'
  | 'FIXED_ASSET'
  | 'ACCUMULATED_DEPRECIATION'
  | 'OTHER_ASSET'
  | 'ACCOUNTS_PAYABLE'
  | 'OTHER_CURRENT_LIABILITY'
  | 'LONG_TERM_LIABILITY'
  | 'EQUITY'
  | 'REVENUE'
  | 'OTHER_INCOME'
  | 'COGS'
  | 'EXPENSE'
  | 'OTHER_EXPENSE';

export type NormalBalance = 'DEBIT' | 'CREDIT';
export type JournalStatus = 'DRAFT' | 'POSTED' | 'VOID';

export interface CoaAccountTypeOption {
  value: CoaAccountType;
  label: string;
  group: 'Aset' | 'Liabilitas' | 'Ekuitas' | 'Pendapatan' | 'Beban';
  defaultNormalBalance: NormalBalance;
}

export const COA_ACCOUNT_TYPE_OPTIONS: CoaAccountTypeOption[] = [
  { value: 'CASH_BANK', label: 'Kas & Bank', group: 'Aset', defaultNormalBalance: 'DEBIT' },
  { value: 'ACCOUNTS_RECEIVABLE', label: 'Piutang Usaha', group: 'Aset', defaultNormalBalance: 'DEBIT' },
  { value: 'INVENTORY', label: 'Persediaan', group: 'Aset', defaultNormalBalance: 'DEBIT' },
  { value: 'OTHER_CURRENT_ASSET', label: 'Aset Lancar Lainnya', group: 'Aset', defaultNormalBalance: 'DEBIT' },
  { value: 'FIXED_ASSET', label: 'Aset Tetap', group: 'Aset', defaultNormalBalance: 'DEBIT' },
  { value: 'ACCUMULATED_DEPRECIATION', label: 'Akumulasi Penyusutan', group: 'Aset', defaultNormalBalance: 'CREDIT' },
  { value: 'OTHER_ASSET', label: 'Aset Lainnya', group: 'Aset', defaultNormalBalance: 'DEBIT' },
  { value: 'ACCOUNTS_PAYABLE', label: 'Utang Usaha', group: 'Liabilitas', defaultNormalBalance: 'CREDIT' },
  { value: 'OTHER_CURRENT_LIABILITY', label: 'Liabilitas Jangka Pendek', group: 'Liabilitas', defaultNormalBalance: 'CREDIT' },
  { value: 'LONG_TERM_LIABILITY', label: 'Liabilitas Jangka Panjang', group: 'Liabilitas', defaultNormalBalance: 'CREDIT' },
  { value: 'EQUITY', label: 'Modal / Ekuitas', group: 'Ekuitas', defaultNormalBalance: 'CREDIT' },
  { value: 'REVENUE', label: 'Pendapatan Usaha', group: 'Pendapatan', defaultNormalBalance: 'CREDIT' },
  { value: 'OTHER_INCOME', label: 'Pendapatan Lainnya', group: 'Pendapatan', defaultNormalBalance: 'CREDIT' },
  { value: 'COGS', label: 'Harga Pokok / Biaya Langsung', group: 'Beban', defaultNormalBalance: 'DEBIT' },
  { value: 'EXPENSE', label: 'Beban Operasional', group: 'Beban', defaultNormalBalance: 'DEBIT' },
  { value: 'OTHER_EXPENSE', label: 'Beban Lainnya', group: 'Beban', defaultNormalBalance: 'DEBIT' },
];

export function getAccountTypeLabel(type: string): string {
  return COA_ACCOUNT_TYPE_OPTIONS.find((opt) => opt.value === type)?.label || type;
}

export function deriveNormalBalance(type: CoaAccountType): NormalBalance {
  return (
    COA_ACCOUNT_TYPE_OPTIONS.find((opt) => opt.value === type)?.defaultNormalBalance || 'DEBIT'
  );
}

export interface CoaAccount {
  id: string;
  propertyId: string;
  code: string;
  name: string;
  accountType: CoaAccountType;
  normalBalance: NormalBalance;
  parentId: string | null;
  parent?: { id: string; code: string; name: string } | null;
  openingBalance: number;
  openingBalanceDate: string | null;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    journalLines: number;
    children: number;
  };
}

export interface CreateCoaPayload {
  code: string;
  name: string;
  accountType: CoaAccountType;
  normalBalance?: NormalBalance;
  parentId?: string | null;
  openingBalance?: number;
  openingBalanceDate?: string | null;
  description?: string | null;
  isActive?: boolean;
}

export interface UpdateCoaPayload extends Partial<CreateCoaPayload> {}

export interface ImportCoaItem {
  code: string;
  name: string;
  accountType: CoaAccountType;
  normalBalance?: NormalBalance;
  parentCode?: string | null;
  openingBalance?: number;
  description?: string | null;
  isActive?: boolean;
}

export interface ImportCoaResult {
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ code: string; message: string }>;
  totalProcessed: number;
}

export interface JournalLine {
  id: string;
  journalEntryId: string;
  accountId: string;
  lineOrder: number;
  debit: number;
  credit: number;
  memo: string | null;
  account: {
    id: string;
    code: string;
    name: string;
    accountType: CoaAccountType;
  };
}

export interface JournalEntry {
  id: string;
  propertyId: string;
  entryNumber: string;
  entryDate: string;
  description: string;
  reference: string | null;
  source: string;
  status: JournalStatus;
  totalDebit: number;
  totalCredit: number;
  createdById: string | null;
  createdBy?: { id: string; fullName: string } | null;
  postedAt: string | null;
  voidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lines: JournalLine[];
}

export interface JournalLineInput {
  accountId: string;
  debit: number;
  credit: number;
  memo?: string | null;
}

export interface CreateJournalPayload {
  entryDate: string;
  entryNumber?: string;
  description: string;
  reference?: string | null;
  status?: 'DRAFT' | 'POSTED';
  lines: JournalLineInput[];
}

export interface UpdateJournalPayload extends Partial<CreateJournalPayload> {}

// ====================================================
// COA API
// ====================================================

export async function fetchCoaList(params?: {
  search?: string;
  accountType?: string;
  includeInactive?: boolean;
}): Promise<CoaAccount[]> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.accountType && params.accountType !== 'ALL') qs.set('accountType', params.accountType);
  if (params?.includeInactive === false) qs.set('includeInactive', 'false');
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<CoaAccount[]>(`/finance/coa${query}`);
}

export async function createCoa(payload: CreateCoaPayload): Promise<CoaAccount> {
  return apiRequest<CoaAccount>('/finance/coa', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCoa(id: string, payload: UpdateCoaPayload): Promise<CoaAccount> {
  return apiRequest<CoaAccount>(`/finance/coa/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteCoa(id: string): Promise<{ deleted: boolean; id: string }> {
  return apiRequest<{ deleted: boolean; id: string }>(`/finance/coa/${id}`, {
    method: 'DELETE',
  });
}

export async function importCoa(
  items: ImportCoaItem[],
  mode: 'UPSERT' | 'SKIP_EXISTING' = 'UPSERT'
): Promise<ImportCoaResult> {
  return apiRequest<ImportCoaResult>('/finance/coa/import', {
    method: 'POST',
    body: JSON.stringify({ items, mode }),
  });
}

// ====================================================
// MANUAL JOURNAL API
// ====================================================

export async function fetchJournalList(params?: {
  status?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}): Promise<JournalEntry[]> {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params?.search) qs.set('search', params.search);
  if (params?.startDate) qs.set('startDate', params.startDate);
  if (params?.endDate) qs.set('endDate', params.endDate);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest<JournalEntry[]>(`/finance/journals${query}`);
}

export async function createJournal(payload: CreateJournalPayload): Promise<JournalEntry> {
  return apiRequest<JournalEntry>('/finance/journals', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateJournal(id: string, payload: UpdateJournalPayload): Promise<JournalEntry> {
  return apiRequest<JournalEntry>(`/finance/journals/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function postJournal(id: string): Promise<JournalEntry> {
  return apiRequest<JournalEntry>(`/finance/journals/${id}/post`, {
    method: 'POST',
  });
}

export async function voidJournal(id: string): Promise<JournalEntry> {
  return apiRequest<JournalEntry>(`/finance/journals/${id}/void`, {
    method: 'POST',
  });
}

export async function deleteJournal(id: string): Promise<{ deleted: boolean; id: string }> {
  return apiRequest<{ deleted: boolean; id: string }>(`/finance/journals/${id}`, {
    method: 'DELETE',
  });
}
