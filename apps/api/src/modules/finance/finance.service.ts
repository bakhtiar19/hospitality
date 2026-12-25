import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma } from '@hospitality/database';
import {
  CreateCoaDto,
  CreateJournalEntryDto,
  ImportCoaDto,
  JournalLineInputDto,
  UpdateCoaDto,
  UpdateJournalEntryDto,
  deriveNormalBalance,
} from './finance.dto.js';

@Injectable()
export class FinanceService {
  // ====================================================
  // CHART OF ACCOUNTS (COA)
  // ====================================================

  async listCoa(propertyId: string, search?: string, accountType?: string, includeInactive = true) {
    const where: any = { propertyId };
    if (!includeInactive) {
      where.isActive = true;
    }
    if (accountType && accountType !== 'ALL') {
      where.accountType = accountType;
    }
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { code: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
      ];
    }

    return prisma.chartOfAccount.findMany({
      where,
      orderBy: [{ code: 'asc' }],
      include: {
        parent: {
          select: { id: true, code: true, name: true },
        },
        _count: {
          select: { journalLines: true, children: true },
        },
      },
    });
  }

  async createCoa(propertyId: string, dto: CreateCoaDto) {
    const code = dto.code.trim();
    const existing = await prisma.chartOfAccount.findUnique({
      where: { propertyId_code: { propertyId, code } },
    });
    if (existing) {
      throw new BadRequestException(`Kode akun "${code}" sudah ada untuk properti ini.`);
    }

    if (dto.parentId) {
      const parent = await prisma.chartOfAccount.findFirst({
        where: { id: dto.parentId, propertyId },
      });
      if (!parent) {
        throw new BadRequestException('Akun induk (parent) tidak ditemukan pada properti ini.');
      }
    }

    const normalBalance = dto.normalBalance ?? deriveNormalBalance(dto.accountType);

    return prisma.chartOfAccount.create({
      data: {
        propertyId,
        code,
        name: dto.name.trim(),
        accountType: dto.accountType,
        normalBalance,
        parentId: dto.parentId ?? null,
        openingBalance: BigInt(Math.round(dto.openingBalance ?? 0)),
        openingBalanceDate: dto.openingBalanceDate ? new Date(dto.openingBalanceDate) : null,
        description: dto.description?.trim() || null,
        isActive: dto.isActive ?? true,
      },
      include: {
        parent: { select: { id: true, code: true, name: true } },
        _count: { select: { journalLines: true, children: true } },
      },
    });
  }

  async updateCoa(propertyId: string, id: string, dto: UpdateCoaDto) {
    const existing = await prisma.chartOfAccount.findFirst({
      where: { id, propertyId },
    });
    if (!existing) {
      throw new NotFoundException('Akun COA tidak ditemukan.');
    }

    const nextCode = dto.code?.trim();
    if (nextCode && nextCode !== existing.code) {
      const dup = await prisma.chartOfAccount.findUnique({
        where: { propertyId_code: { propertyId, code: nextCode } },
      });
      if (dup) {
        throw new BadRequestException(`Kode akun "${nextCode}" sudah digunakan.`);
      }
    }

    if (dto.parentId !== undefined) {
      if (dto.parentId === id) {
        throw new BadRequestException('Akun tidak boleh menjadi induk dirinya sendiri.');
      }
      if (dto.parentId) {
        const parent = await prisma.chartOfAccount.findFirst({
          where: { id: dto.parentId, propertyId },
        });
        if (!parent) {
          throw new BadRequestException('Akun induk tidak ditemukan pada properti ini.');
        }
        // Prevent 2-level or deeper circular hierarchy
        let cursor: string | null = parent.parentId;
        while (cursor) {
          if (cursor === id) {
            throw new BadRequestException('Terjadi referensi melingkar pada hierarki akun induk.');
          }
          const ancestor = await prisma.chartOfAccount.findUnique({
            where: { id: cursor },
            select: { parentId: true },
          });
          cursor = ancestor?.parentId ?? null;
        }
      }
    }

    const nextAccountType = dto.accountType ?? existing.accountType;
    const nextNormalBalance =
      dto.normalBalance ??
      (dto.accountType ? deriveNormalBalance(dto.accountType) : existing.normalBalance);

    return prisma.chartOfAccount.update({
      where: { id },
      data: {
        code: nextCode ?? existing.code,
        name: dto.name !== undefined ? dto.name.trim() : existing.name,
        accountType: nextAccountType,
        normalBalance: nextNormalBalance,
        parentId: dto.parentId !== undefined ? dto.parentId : existing.parentId,
        openingBalance:
          dto.openingBalance !== undefined
            ? BigInt(Math.round(dto.openingBalance))
            : existing.openingBalance,
        openingBalanceDate:
          dto.openingBalanceDate !== undefined
            ? dto.openingBalanceDate
              ? new Date(dto.openingBalanceDate)
              : null
            : existing.openingBalanceDate,
        description:
          dto.description !== undefined ? dto.description?.trim() || null : existing.description,
        isActive: dto.isActive !== undefined ? dto.isActive : existing.isActive,
      },
      include: {
        parent: { select: { id: true, code: true, name: true } },
        _count: { select: { journalLines: true, children: true } },
      },
    });
  }

  async deleteCoa(propertyId: string, id: string) {
    const existing = await prisma.chartOfAccount.findFirst({
      where: { id, propertyId },
      include: {
        _count: { select: { journalLines: true, children: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Akun COA tidak ditemukan.');
    }
    if (existing._count.journalLines > 0) {
      throw new BadRequestException(
        'Akun ini sudah memiliki transaksi jurnal sehingga tidak dapat dihapus. Nonaktifkan akun sebagai gantinya.'
      );
    }
    if (existing._count.children > 0) {
      throw new BadRequestException(
        'Akun ini masih memiliki sub-akun. Hapus atau pindahkan sub-akun terlebih dahulu.'
      );
    }

    await prisma.chartOfAccount.delete({ where: { id } });
    return { deleted: true, id };
  }

  async importCoa(propertyId: string, dto: ImportCoaDto) {
    const mode = dto.mode ?? 'UPSERT';
    let created = 0;
    let updated = 0;
    let skipped = 0;
    const errors: Array<{ code: string; message: string }> = [];

    // Pass 1: Create or update accounts without parent link first
    const codeToId = new Map<string, string>();
    const existingAll = await prisma.chartOfAccount.findMany({
      where: { propertyId },
      select: { id: true, code: true },
    });
    for (const acc of existingAll) {
      codeToId.set(acc.code, acc.id);
    }

    for (const item of dto.items) {
      const code = item.code.trim();
      const normalBalance = item.normalBalance ?? deriveNormalBalance(item.accountType);
      const existingId = codeToId.get(code);

      try {
        if (existingId) {
          if (mode === 'SKIP_EXISTING') {
            skipped += 1;
            continue;
          }
          await prisma.chartOfAccount.update({
            where: { id: existingId },
            data: {
              name: item.name.trim(),
              accountType: item.accountType,
              normalBalance,
              openingBalance: BigInt(Math.round(item.openingBalance ?? 0)),
              description: item.description?.trim() || null,
              isActive: item.isActive ?? true,
            },
          });
          updated += 1;
        } else {
          const createdAcc = await prisma.chartOfAccount.create({
            data: {
              propertyId,
              code,
              name: item.name.trim(),
              accountType: item.accountType,
              normalBalance,
              openingBalance: BigInt(Math.round(item.openingBalance ?? 0)),
              description: item.description?.trim() || null,
              isActive: item.isActive ?? true,
            },
          });
          codeToId.set(code, createdAcc.id);
          created += 1;
        }
      } catch (err: any) {
        errors.push({ code, message: err?.message || 'Gagal memproses akun' });
      }
    }

    // Pass 2: Resolve parentCode -> parentId
    for (const item of dto.items) {
      const code = item.code.trim();
      const parentCode = item.parentCode?.trim();
      if (!parentCode) continue;

      const accId = codeToId.get(code);
      const parentId = codeToId.get(parentCode);
      if (!accId) continue;

      if (!parentId) {
        errors.push({
          code,
          message: `Parent code "${parentCode}" tidak ditemukan.`,
        });
        continue;
      }
      if (parentId === accId) {
        errors.push({
          code,
          message: `Akun "${code}" tidak boleh menjadi induk dirinya sendiri.`,
        });
        continue;
      }

      await prisma.chartOfAccount.update({
        where: { id: accId },
        data: { parentId },
      });
    }

    return {
      created,
      updated,
      skipped,
      errors,
      totalProcessed: dto.items.length,
    };
  }

  // ====================================================
  // MANUAL JOURNAL ENTRIES (JURNAL UMUM)
  // ====================================================

  private async validateJournalLines(propertyId: string, lines: JournalLineInputDto[]) {
    if (!lines || lines.length < 2) {
      throw new BadRequestException('Jurnal minimal harus memiliki 2 baris (Debit & Kredit).');
    }

    let totalDebit = 0;
    let totalCredit = 0;
    const accountIds = new Set<string>();

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const debit = Math.round(line.debit || 0);
      const credit = Math.round(line.credit || 0);

      if (debit < 0 || credit < 0) {
        throw new BadRequestException(`Baris ${i + 1}: nominal Debit/Kredit tidak boleh negatif.`);
      }
      if (debit === 0 && credit === 0) {
        throw new BadRequestException(`Baris ${i + 1}: salah satu Debit atau Kredit harus > 0.`);
      }
      if (debit > 0 && credit > 0) {
        throw new BadRequestException(
          `Baris ${i + 1}: tidak boleh mengisi Debit dan Kredit sekaligus dalam satu baris.`
        );
      }

      totalDebit += debit;
      totalCredit += credit;
      accountIds.add(line.accountId);
    }

    if (totalDebit === 0 || totalDebit !== totalCredit) {
      throw new BadRequestException(
        `Jurnal tidak seimbang (Debit: ${totalDebit}, Kredit: ${totalCredit}). Total Debit harus sama dengan Total Kredit.`
      );
    }

    const accounts = await prisma.chartOfAccount.findMany({
      where: {
        propertyId,
        id: { in: Array.from(accountIds) },
      },
      select: { id: true, code: true, name: true, isActive: true },
    });

    if (accounts.length !== accountIds.size) {
      throw new BadRequestException('Salah satu akun COA tidak ditemukan pada properti ini.');
    }

    const inactive = accounts.find((a) => !a.isActive);
    if (inactive) {
      throw new BadRequestException(
        `Akun "${inactive.code} - ${inactive.name}" berstatus non-aktif dan tidak dapat digunakan.`
      );
    }

    return { totalDebit: BigInt(totalDebit), totalCredit: BigInt(totalCredit) };
  }

  private async generateEntryNumber(propertyId: string, entryDate: Date): Promise<string> {
    const yyyy = entryDate.getUTCFullYear();
    const mm = String(entryDate.getUTCMonth() + 1).padStart(2, '0');
    const prefix = `JV-${yyyy}${mm}-`;

    const latest = await prisma.journalEntry.findFirst({
      where: {
        propertyId,
        entryNumber: { startsWith: prefix },
      },
      orderBy: { entryNumber: 'desc' },
      select: { entryNumber: true },
    });

    let nextSeq = 1;
    if (latest?.entryNumber) {
      const tail = latest.entryNumber.slice(prefix.length);
      const parsed = parseInt(tail, 10);
      if (!Number.isNaN(parsed)) {
        nextSeq = parsed + 1;
      }
    }

    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

  async listJournals(
    propertyId: string,
    filters?: { status?: string; search?: string; startDate?: string; endDate?: string }
  ) {
    const where: any = { propertyId };

    if (filters?.status && filters.status !== 'ALL') {
      where.status = filters.status;
    }
    if (filters?.startDate || filters?.endDate) {
      where.entryDate = {};
      if (filters.startDate) where.entryDate.gte = new Date(filters.startDate);
      if (filters.endDate) where.entryDate.lte = new Date(filters.endDate);
    }
    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { entryNumber: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { reference: { contains: q, mode: 'insensitive' } },
      ];
    }

    return prisma.journalEntry.findMany({
      where,
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        createdBy: { select: { id: true, fullName: true } },
        lines: {
          orderBy: { lineOrder: 'asc' },
          include: {
            account: {
              select: { id: true, code: true, name: true, accountType: true },
            },
          },
        },
      },
    });
  }

  async getJournal(propertyId: string, id: string) {
    const entry = await prisma.journalEntry.findFirst({
      where: { id, propertyId },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        lines: {
          orderBy: { lineOrder: 'asc' },
          include: {
            account: {
              select: { id: true, code: true, name: true, accountType: true },
            },
          },
        },
      },
    });
    if (!entry) {
      throw new NotFoundException('Jurnal tidak ditemukan.');
    }
    return entry;
  }

  async createJournal(propertyId: string, userId: string, dto: CreateJournalEntryDto) {
    const entryDate = new Date(dto.entryDate);
    if (Number.isNaN(entryDate.getTime())) {
      throw new BadRequestException('Format tanggal jurnal tidak valid.');
    }

    const { totalDebit, totalCredit } = await this.validateJournalLines(propertyId, dto.lines);

    const entryNumber = dto.entryNumber?.trim()
      ? dto.entryNumber.trim()
      : await this.generateEntryNumber(propertyId, entryDate);

    const dup = await prisma.journalEntry.findUnique({
      where: { propertyId_entryNumber: { propertyId, entryNumber } },
    });
    if (dup) {
      throw new BadRequestException(`Nomor jurnal "${entryNumber}" sudah digunakan.`);
    }

    const status = dto.status ?? 'POSTED';

    return prisma.$transaction(async (tx) => {
      return tx.journalEntry.create({
        data: {
          propertyId,
          entryNumber,
          entryDate,
          description: dto.description.trim(),
          reference: dto.reference?.trim() || null,
          source: 'MANUAL',
          status,
          totalDebit,
          totalCredit,
          createdById: userId,
          postedAt: status === 'POSTED' ? new Date() : null,
          lines: {
            create: dto.lines.map((line, index) => ({
              accountId: line.accountId,
              lineOrder: index + 1,
              debit: BigInt(Math.round(line.debit || 0)),
              credit: BigInt(Math.round(line.credit || 0)),
              memo: line.memo?.trim() || null,
            })),
          },
        },
        include: {
          createdBy: { select: { id: true, fullName: true } },
          lines: {
            orderBy: { lineOrder: 'asc' },
            include: {
              account: {
                select: { id: true, code: true, name: true, accountType: true },
              },
            },
          },
        },
      });
    });
  }

  async updateJournal(propertyId: string, id: string, dto: UpdateJournalEntryDto) {
    const existing = await prisma.journalEntry.findFirst({
      where: { id, propertyId },
      include: { lines: true },
    });
    if (!existing) {
      throw new NotFoundException('Jurnal tidak ditemukan.');
    }
    if (existing.status !== 'DRAFT') {
      throw new BadRequestException(
        'Hanya jurnal berstatus DRAFT yang dapat diubah. Gunakan Void untuk membatalkan jurnal yang sudah POSTED.'
      );
    }

    const nextDate = dto.entryDate ? new Date(dto.entryDate) : existing.entryDate;
    if (Number.isNaN(nextDate.getTime())) {
      throw new BadRequestException('Format tanggal jurnal tidak valid.');
    }

    const nextNumber = dto.entryNumber?.trim() || existing.entryNumber;
    if (nextNumber !== existing.entryNumber) {
      const dup = await prisma.journalEntry.findUnique({
        where: { propertyId_entryNumber: { propertyId, entryNumber: nextNumber } },
      });
      if (dup) {
        throw new BadRequestException(`Nomor jurnal "${nextNumber}" sudah digunakan.`);
      }
    }

    let totalDebit = existing.totalDebit;
    let totalCredit = existing.totalCredit;
    if (dto.lines) {
      const validated = await this.validateJournalLines(propertyId, dto.lines);
      totalDebit = validated.totalDebit;
      totalCredit = validated.totalCredit;
    }

    const nextStatus = dto.status ?? existing.status;

    return prisma.$transaction(async (tx) => {
      if (dto.lines) {
        await tx.journalLine.deleteMany({ where: { journalEntryId: id } });
      }

      return tx.journalEntry.update({
        where: { id },
        data: {
          entryNumber: nextNumber,
          entryDate: nextDate,
          description: dto.description !== undefined ? dto.description.trim() : existing.description,
          reference:
            dto.reference !== undefined ? dto.reference?.trim() || null : existing.reference,
          status: nextStatus,
          totalDebit,
          totalCredit,
          postedAt: nextStatus === 'POSTED' ? new Date() : null,
          ...(dto.lines
            ? {
                lines: {
                  create: dto.lines.map((line, index) => ({
                    accountId: line.accountId,
                    lineOrder: index + 1,
                    debit: BigInt(Math.round(line.debit || 0)),
                    credit: BigInt(Math.round(line.credit || 0)),
                    memo: line.memo?.trim() || null,
                  })),
                },
              }
            : {}),
        },
        include: {
          createdBy: { select: { id: true, fullName: true } },
          lines: {
            orderBy: { lineOrder: 'asc' },
            include: {
              account: {
                select: { id: true, code: true, name: true, accountType: true },
              },
            },
          },
        },
      });
    });
  }

  async postJournal(propertyId: string, id: string) {
    const existing = await prisma.journalEntry.findFirst({
      where: { id, propertyId },
      include: { lines: true },
    });
    if (!existing) {
      throw new NotFoundException('Jurnal tidak ditemukan.');
    }
    if (existing.status !== 'DRAFT') {
      throw new BadRequestException('Hanya jurnal berstatus DRAFT yang dapat di-post.');
    }

    await this.validateJournalLines(
      propertyId,
      existing.lines.map((l) => ({
        accountId: l.accountId,
        debit: Number(l.debit),
        credit: Number(l.credit),
        memo: l.memo,
      }))
    );

    return prisma.journalEntry.update({
      where: { id },
      data: {
        status: 'POSTED',
        postedAt: new Date(),
      },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        lines: {
          orderBy: { lineOrder: 'asc' },
          include: {
            account: {
              select: { id: true, code: true, name: true, accountType: true },
            },
          },
        },
      },
    });
  }

  async voidJournal(propertyId: string, id: string) {
    const existing = await prisma.journalEntry.findFirst({
      where: { id, propertyId },
    });
    if (!existing) {
      throw new NotFoundException('Jurnal tidak ditemukan.');
    }
    if (existing.status !== 'POSTED') {
      throw new BadRequestException('Hanya jurnal berstatus POSTED yang dapat di-void.');
    }

    return prisma.journalEntry.update({
      where: { id },
      data: {
        status: 'VOID',
        voidedAt: new Date(),
      },
      include: {
        createdBy: { select: { id: true, fullName: true } },
        lines: {
          orderBy: { lineOrder: 'asc' },
          include: {
            account: {
              select: { id: true, code: true, name: true, accountType: true },
            },
          },
        },
      },
    });
  }

  async deleteJournal(propertyId: string, id: string) {
    const existing = await prisma.journalEntry.findFirst({
      where: { id, propertyId },
    });
    if (!existing) {
      throw new NotFoundException('Jurnal tidak ditemukan.');
    }
    if (existing.status !== 'DRAFT') {
      throw new BadRequestException(
        'Jurnal yang sudah POSTED atau VOID tidak boleh dihapus. Gunakan fitur Void jika ingin membatalkan.'
      );
    }

    await prisma.journalEntry.delete({ where: { id } });
    return { deleted: true, id };
  }
}
