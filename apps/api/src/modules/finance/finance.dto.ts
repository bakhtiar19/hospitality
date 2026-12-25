import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const COA_ACCOUNT_TYPES = [
  'CASH_BANK',
  'ACCOUNTS_RECEIVABLE',
  'INVENTORY',
  'OTHER_CURRENT_ASSET',
  'FIXED_ASSET',
  'ACCUMULATED_DEPRECIATION',
  'OTHER_ASSET',
  'ACCOUNTS_PAYABLE',
  'OTHER_CURRENT_LIABILITY',
  'LONG_TERM_LIABILITY',
  'EQUITY',
  'REVENUE',
  'OTHER_INCOME',
  'COGS',
  'EXPENSE',
  'OTHER_EXPENSE',
] as const;

export type CoaAccountType = (typeof COA_ACCOUNT_TYPES)[number];

export const NORMAL_BALANCES = ['DEBIT', 'CREDIT'] as const;
export type NormalBalance = (typeof NORMAL_BALANCES)[number];

export const JOURNAL_STATUSES = ['DRAFT', 'POSTED', 'VOID'] as const;
export type JournalStatus = (typeof JOURNAL_STATUSES)[number];

export function deriveNormalBalance(accountType: string): NormalBalance {
  switch (accountType) {
    case 'CASH_BANK':
    case 'ACCOUNTS_RECEIVABLE':
    case 'INVENTORY':
    case 'OTHER_CURRENT_ASSET':
    case 'FIXED_ASSET':
    case 'OTHER_ASSET':
    case 'COGS':
    case 'EXPENSE':
    case 'OTHER_EXPENSE':
      return 'DEBIT';
    case 'ACCUMULATED_DEPRECIATION':
    case 'ACCOUNTS_PAYABLE':
    case 'OTHER_CURRENT_LIABILITY':
    case 'LONG_TERM_LIABILITY':
    case 'EQUITY':
    case 'REVENUE':
    case 'OTHER_INCOME':
      return 'CREDIT';
    default:
      return 'DEBIT';
  }
}

export class CreateCoaDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @IsString()
  @IsIn(COA_ACCOUNT_TYPES)
  accountType!: CoaAccountType;

  @IsOptional()
  @IsString()
  @IsIn(NORMAL_BALANCES)
  normalBalance?: NormalBalance;

  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  openingBalance?: number;

  @IsOptional()
  @IsString()
  openingBalanceDate?: string | null;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCoaDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @IsIn(COA_ACCOUNT_TYPES)
  accountType?: CoaAccountType;

  @IsOptional()
  @IsString()
  @IsIn(NORMAL_BALANCES)
  normalBalance?: NormalBalance;

  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  openingBalance?: number;

  @IsOptional()
  @IsString()
  openingBalanceDate?: string | null;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ImportCoaItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @IsString()
  @IsIn(COA_ACCOUNT_TYPES)
  accountType!: CoaAccountType;

  @IsOptional()
  @IsString()
  @IsIn(NORMAL_BALANCES)
  normalBalance?: NormalBalance;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  parentCode?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  openingBalance?: number;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ImportCoaDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ImportCoaItemDto)
  items!: ImportCoaItemDto[];

  @IsOptional()
  @IsIn(['UPSERT', 'SKIP_EXISTING'])
  mode?: 'UPSERT' | 'SKIP_EXISTING';
}

export class JournalLineInputDto {
  @IsUUID()
  accountId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  debit!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  credit!: number;

  @IsOptional()
  @IsString()
  memo?: string | null;
}

export class CreateJournalEntryDto {
  @IsString()
  @IsNotEmpty()
  entryDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  entryNumber?: string;

  @IsString()
  @IsNotEmpty()
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string | null;

  @IsOptional()
  @IsIn(['DRAFT', 'POSTED'])
  status?: 'DRAFT' | 'POSTED';

  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => JournalLineInputDto)
  lines!: JournalLineInputDto[];
}

export class UpdateJournalEntryDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  entryDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  entryNumber?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string | null;

  @IsOptional()
  @IsIn(['DRAFT', 'POSTED'])
  status?: 'DRAFT' | 'POSTED';

  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => JournalLineInputDto)
  lines?: JournalLineInputDto[];
}
