import { Injectable } from '@nestjs/common';
import { prisma } from '@hospitality/database';

interface PeriodBounds {
  dayStart: Date;
  dayEnd: Date;
  mtdStart: Date;
  ytdStart: Date;
  dayCountMtd: number;
  dayCountYtd: number;
}

const ASSET_TYPES = new Set([
  'CASH_BANK',
  'ACCOUNTS_RECEIVABLE',
  'INVENTORY',
  'OTHER_CURRENT_ASSET',
  'FIXED_ASSET',
  'ACCUMULATED_DEPRECIATION',
  'OTHER_ASSET',
]);

const LIABILITY_TYPES = new Set([
  'ACCOUNTS_PAYABLE',
  'OTHER_CURRENT_LIABILITY',
  'LONG_TERM_LIABILITY',
]);

const EQUITY_TYPES = new Set(['EQUITY']);
const REVENUE_TYPES = new Set(['REVENUE', 'OTHER_INCOME']);
const EXPENSE_TYPES = new Set(['COGS', 'EXPENSE', 'OTHER_EXPENSE']);

@Injectable()
export class ReportsService {
  private getPeriodBounds(dateStr?: string): { date: string } & PeriodBounds {
    const base = dateStr ? new Date(`${dateStr}T00:00:00.000Z`) : new Date();
    const yyyy = base.getUTCFullYear();
    const mm = base.getUTCMonth();
    const dd = base.getUTCDate();

    const dayStart = new Date(Date.UTC(yyyy, mm, dd, 0, 0, 0, 0));
    const dayEnd = new Date(Date.UTC(yyyy, mm, dd, 23, 59, 59, 999));
    const mtdStart = new Date(Date.UTC(yyyy, mm, 1, 0, 0, 0, 0));
    const ytdStart = new Date(Date.UTC(yyyy, 0, 1, 0, 0, 0, 0));

    const dayCountMtd = dd;
    const dayCountYtd =
      Math.floor((dayStart.getTime() - ytdStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;

    return {
      date: `${yyyy}-${String(mm + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`,
      dayStart,
      dayEnd,
      mtdStart,
      ytdStart,
      dayCountMtd,
      dayCountYtd,
    };
  }

  private getDateRange(startDateStr?: string, endDateStr?: string) {
    const now = new Date();
    const startDate = startDateStr
      ? new Date(`${startDateStr}T00:00:00.000Z`)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
    const endDate = endDateStr
      ? new Date(`${endDateStr}T23:59:59.999Z`)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
    return {
      startDate,
      endDate,
      startStr: startDate.toISOString().slice(0, 10),
      endStr: endDate.toISOString().slice(0, 10),
    };
  }

  // 1. DAILY MANAGER REPORT (This Date | MTD | YTD)
  async getDailyManagerReport(propertyId: string, dateStr?: string, source?: string) {
    const bounds = this.getPeriodBounds(dateStr);
    const sourceFilter = source && source !== 'ALL' ? source : undefined;

    const [rooms, bookingRoomsYtd, bookingsYtd, folioTxYtd] = await Promise.all([
      prisma.room.findMany({
        where: { propertyId },
        select: { id: true, operationalStatus: true },
      }),
      prisma.bookingRoom.findMany({
        where: {
          booking: {
            propertyId,
            ...(sourceFilter ? { bookingSource: sourceFilter } : {}),
          },
          checkInDate: { lte: bounds.dayEnd },
          checkOutDate: { gt: bounds.ytdStart },
        },
        select: {
          roomRate: true,
          checkInDate: true,
          checkOutDate: true,
          booking: { select: { status: true } },
        },
      }),
      prisma.booking.findMany({
        where: {
          propertyId,
          ...(sourceFilter ? { bookingSource: sourceFilter } : {}),
          checkInDate: { lte: bounds.dayEnd },
          checkOutDate: { gte: bounds.ytdStart },
        },
        select: {
          id: true,
          status: true,
          checkInDate: true,
          checkOutDate: true,
          bookingRooms: { select: { id: true } },
        },
      }),
      prisma.folioTransaction.findMany({
        where: {
          folio: {
            propertyId,
            ...(sourceFilter ? { booking: { bookingSource: sourceFilter } } : {}),
          },
          createdAt: { gte: bounds.ytdStart, lte: bounds.dayEnd },
          transactionType: 'CHARGE',
        },
        select: {
          category: true,
          amount: true,
          createdAt: true,
        },
      }),
    ]);

    const totalRoomsPerDay = rooms.length;
    const oooRoomsPerDay = rooms.filter(
      (r) => r.operationalStatus === 'OUT_OF_ORDER' || r.operationalStatus === 'MAINTENANCE'
    ).length;

    const computePeriod = (start: Date, end: Date, daysCount: number) => {
      const totalRoom = totalRoomsPerDay * daysCount;
      const outOfOrderRoom = oooRoomsPerDay * daysCount;
      const roomAvailable = Math.max(0, totalRoom - outOfOrderRoom);

      let roomSold = 0;
      let roomRevenueTotal = 0;

      for (const br of bookingRoomsYtd) {
        const st = br.booking.status;
        if (st === 'CANCELLED' || st === 'NO_SHOW') continue;

        const brStart = new Date(br.checkInDate);
        const brEnd = new Date(br.checkOutDate);
        const overlapStart = brStart > start ? brStart : start;
        const overlapEndDay = new Date(end);
        overlapEndDay.setUTCHours(0, 0, 0, 0);
        const overlapEnd =
          brEnd < new Date(overlapEndDay.getTime() + 86400000)
            ? brEnd
            : new Date(overlapEndDay.getTime() + 86400000);

        const nights = Math.floor(
          (overlapEnd.getTime() - overlapStart.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (nights > 0) {
          roomSold += nights;
          roomRevenueTotal += Number(br.roomRate) * nights;
        }
      }

      let numberBookings = 0;
      let arrivalRoom = 0;
      let departureRoom = 0;
      let cancelRoom = 0;
      let cancelBooking = 0;
      let noShow = 0;

      for (const b of bookingsYtd) {
        const ci = new Date(b.checkInDate);
        const co = new Date(b.checkOutDate);
        const roomCount = Math.max(1, b.bookingRooms.length);

        const inRange = (d: Date) => d >= start && d <= end;
        const overlaps = ci <= end && co > start;

        if (b.status === 'CANCELLED') {
          if (inRange(ci)) {
            cancelBooking += 1;
            cancelRoom += roomCount;
          }
          continue;
        }
        if (b.status === 'NO_SHOW') {
          if (inRange(ci)) {
            noShow += roomCount;
          }
          continue;
        }

        if (overlaps) numberBookings += 1;
        if (inRange(ci)) arrivalRoom += roomCount;
        if (inRange(co)) departureRoom += roomCount;
      }

      let extraRevenue = 0;
      let taxes = 0;
      for (const tx of folioTxYtd) {
        if (tx.createdAt < start || tx.createdAt > end) continue;
        if (tx.category === 'ADDON') extraRevenue += Number(tx.amount);
        else if (tx.category === 'TAX_PBJT' || tx.category === 'SERVICE_CHARGE') {
          taxes += Number(tx.amount);
        }
      }

      const occupancy = roomAvailable > 0 ? (roomSold / roomAvailable) * 100 : 0;
      const averageRoomRate = roomSold > 0 ? Math.round(roomRevenueTotal / roomSold) : 0;
      const revpar = roomAvailable > 0 ? Math.round(roomRevenueTotal / roomAvailable) : 0;

      return {
        totalRoom,
        outOfOrderRoom,
        roomAvailable,
        roomSold,
        occupancy: Number(occupancy.toFixed(1)),
        numberBookings,
        roomRevenueTotal,
        averageRoomRate,
        revpar,
        extraRevenue,
        taxes,
        netRevenueTotal: roomRevenueTotal + extraRevenue,
        arrivalRoom,
        departureRoom,
        cancelRoom,
        cancelBooking,
        noShow,
      };
    };

    return {
      date: bounds.date,
      thisDate: computePeriod(bounds.dayStart, bounds.dayEnd, 1),
      mtd: computePeriod(bounds.mtdStart, bounds.dayEnd, bounds.dayCountMtd),
      ytd: computePeriod(bounds.ytdStart, bounds.dayEnd, bounds.dayCountYtd),
    };
  }

  // 2. TRANSACTION TYPE & PAYMENT REPORT
  async getTransactionTypeReport(propertyId: string, dateStr?: string, paymentMethod?: string) {
    const bounds = this.getPeriodBounds(dateStr);
    const methodFilter = paymentMethod && paymentMethod !== 'ALL' ? paymentMethod : undefined;

    const [folioTxYtd, paymentsYtd] = await Promise.all([
      prisma.folioTransaction.findMany({
        where: {
          folio: { propertyId },
          createdAt: { gte: bounds.ytdStart, lte: bounds.dayEnd },
        },
        select: {
          transactionType: true,
          category: true,
          amount: true,
          createdAt: true,
        },
      }),
      prisma.payment.findMany({
        where: {
          propertyId,
          status: 'SUCCESS',
          ...(methodFilter ? { paymentMethod: methodFilter } : {}),
          createdAt: { gte: bounds.ytdStart, lte: bounds.dayEnd },
        },
        select: {
          paymentMethod: true,
          amount: true,
          createdAt: true,
        },
      }),
    ]);

    const sumTx = (start: Date, end: Date) => {
      let roomCharges = 0;
      let extras = 0;
      let taxes = 0;
      let other = 0;

      for (const tx of folioTxYtd) {
        if (tx.createdAt < start || tx.createdAt > end) continue;
        if (tx.transactionType !== 'CHARGE') continue;
        const amt = Number(tx.amount);
        if (tx.category === 'ROOM') roomCharges += amt;
        else if (tx.category === 'ADDON') extras += amt;
        else if (tx.category === 'TAX_PBJT' || tx.category === 'SERVICE_CHARGE') taxes += amt;
        else other += amt;
      }

      let otaPay = 0;
      let cash = 0;
      let bankTransfer = 0;
      let edcCard = 0;
      let qris = 0;
      let otherPay = 0;

      for (const p of paymentsYtd) {
        if (p.createdAt < start || p.createdAt > end) continue;
        const amt = Number(p.amount);
        switch (p.paymentMethod) {
          case 'OTA_VIRTUAL_CARD':
            otaPay += amt;
            break;
          case 'CASH':
            cash += amt;
            break;
          case 'BANK_TRANSFER':
          case 'VIRTUAL_ACCOUNT':
            bankTransfer += amt;
            break;
          case 'EDC_CARD':
            edcCard += amt;
            break;
          case 'QRIS':
            qris += amt;
            break;
          default:
            otherPay += amt;
        }
      }

      return {
        roomCharges,
        extras,
        other,
        taxes,
        totalCharges: roomCharges + extras + other + taxes,
        payments: {
          otaPay,
          cash,
          bankTransfer,
          edcCard,
          qris,
          otherPay,
          totalPayments: otaPay + cash + bankTransfer + edcCard + qris + otherPay,
        },
      };
    };

    return {
      date: bounds.date,
      thisDate: sumTx(bounds.dayStart, bounds.dayEnd),
      mtd: sumTx(bounds.mtdStart, bounds.dayEnd),
      ytd: sumTx(bounds.ytdStart, bounds.dayEnd),
    };
  }

  // 3. OPERATIONAL RESERVATIONS / GUEST REPORT
  async getReservationsReport(
    propertyId: string,
    filters?: {
      startDate?: string;
      endDate?: string;
      status?: string;
      source?: string;
      roomTypeId?: string;
      search?: string;
    }
  ) {
    const { startDate, endDate, startStr, endStr } = this.getDateRange(
      filters?.startDate,
      filters?.endDate
    );

    const where: any = {
      propertyId,
      checkInDate: { lte: endDate },
      checkOutDate: { gte: startDate },
    };

    if (filters?.status && filters.status !== 'ALL') {
      where.status = filters.status;
    }
    if (filters?.source && filters.source !== 'ALL') {
      where.bookingSource = filters.source;
    }
    if (filters?.roomTypeId && filters.roomTypeId !== 'ALL') {
      where.bookingRooms = { some: { roomTypeId: filters.roomTypeId } };
    }
    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { bookingNumber: { contains: q, mode: 'insensitive' } },
        { channelReference: { contains: q, mode: 'insensitive' } },
        { primaryGuest: { firstName: { contains: q, mode: 'insensitive' } } },
        { primaryGuest: { lastName: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [bookings, roomTypes] = await Promise.all([
      prisma.booking.findMany({
        where,
        orderBy: [{ checkInDate: 'asc' }, { createdAt: 'desc' }],
        include: {
          primaryGuest: { select: { firstName: true, lastName: true, phone: true } },
          bookingRooms: {
            include: {
              roomType: { select: { id: true, name: true } },
              room: { select: { roomNumber: true } },
            },
          },
        },
      }),
      prisma.roomType.findMany({
        where: { propertyId },
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
      }),
    ]);

    const rows = bookings.map((b) => {
      const ci = new Date(b.checkInDate);
      const co = new Date(b.checkOutDate);
      const nights = Math.max(1, Math.round((co.getTime() - ci.getTime()) / 86400000));
      const roomNames = b.bookingRooms
        .map((br) => br.room?.roomNumber || 'Unassigned')
        .join(', ');
      const roomTypeNames = Array.from(
        new Set(b.bookingRooms.map((br) => br.roomType?.name || '-'))
      ).join(', ');
      const totalAmount = Number(b.totalAmount);
      const totalPaid = Number(b.totalPaid);

      return {
        id: b.id,
        bookingNumber: b.bookingNumber,
        channelReference: b.channelReference,
        guestName:
          [b.primaryGuest?.firstName, b.primaryGuest?.lastName].filter(Boolean).join(' ') || '-',
        guestPhone: b.primaryGuest?.phone || null,
        bookingSource: b.bookingSource,
        status: b.status,
        paymentStatus: b.paymentStatus,
        roomType: roomTypeNames || '-',
        roomNumber: roomNames || '-',
        checkInDate: ci.toISOString().slice(0, 10),
        checkOutDate: co.toISOString().slice(0, 10),
        nights,
        totalAmount,
        totalPaid,
        balance: Math.max(0, totalAmount - totalPaid),
      };
    });

    const summary = {
      totalBookings: rows.length,
      totalNights: rows.reduce((s, r) => s + r.nights, 0),
      totalRevenue: rows.reduce((s, r) => s + r.totalAmount, 0),
      totalPaid: rows.reduce((s, r) => s + r.totalPaid, 0),
      totalBalance: rows.reduce((s, r) => s + r.balance, 0),
    };

    return {
      startDate: startStr,
      endDate: endStr,
      roomTypes,
      summary,
      rows,
    };
  }

  // 4. PROFIT & LOSS (P&L) FROM COA & JOURNALS
  async getProfitLossReport(
    propertyId: string,
    startDateStr?: string,
    endDateStr?: string,
    includeZero = true,
    includeDraft = false
  ) {
    const { startDate, endDate, startStr, endStr } = this.getDateRange(startDateStr, endDateStr);
    const statuses = includeDraft ? ['POSTED', 'DRAFT'] : ['POSTED'];
    const pnlTypes = [...REVENUE_TYPES, ...EXPENSE_TYPES];

    const accounts = await prisma.chartOfAccount.findMany({
      where: {
        propertyId,
        accountType: { in: pnlTypes },
      },
      orderBy: { code: 'asc' },
      include: {
        journalLines: {
          where: {
            journalEntry: {
              propertyId,
              status: { in: statuses },
              entryDate: { gte: startDate, lte: endDate },
            },
          },
          select: { debit: true, credit: true },
        },
      },
    });

    const revenueItems: Array<{
      id: string;
      code: string;
      name: string;
      accountType: string;
      amount: number;
    }> = [];
    const expenseItems: Array<{
      id: string;
      code: string;
      name: string;
      accountType: string;
      amount: number;
    }> = [];

    for (const acc of accounts) {
      let totalDebit = 0;
      let totalCredit = 0;
      for (const l of acc.journalLines) {
        totalDebit += Number(l.debit);
        totalCredit += Number(l.credit);
      }

      if (REVENUE_TYPES.has(acc.accountType)) {
        const amount = totalCredit - totalDebit;
        if (amount !== 0 || (includeZero && acc.isActive)) {
          revenueItems.push({
            id: acc.id,
            code: acc.code,
            name: acc.name,
            accountType: acc.accountType,
            amount,
          });
        }
      } else {
        const amount = totalDebit - totalCredit;
        if (amount !== 0 || (includeZero && acc.isActive)) {
          expenseItems.push({
            id: acc.id,
            code: acc.code,
            name: acc.name,
            accountType: acc.accountType,
            amount,
          });
        }
      }
    }

    const totalRevenue = revenueItems.reduce((s, i) => s + i.amount, 0);
    const totalExpense = expenseItems.reduce((s, i) => s + i.amount, 0);
    const netProfit = totalRevenue - totalExpense;
    const gopPercent = totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(2)) : 0;

    return {
      startDate: startStr,
      endDate: endStr,
      revenueItems,
      expenseItems,
      totalRevenue,
      totalExpense,
      netProfit,
      gopPercent,
    };
  }

  // 5. GENERAL LEDGER (BUKU BESAR)
  async getGeneralLedgerReport(
    propertyId: string,
    filters?: {
      startDate?: string;
      endDate?: string;
      accountId?: string;
      includeDraft?: boolean;
      includeZero?: boolean;
    }
  ) {
    const { startDate, endDate, startStr, endStr } = this.getDateRange(
      filters?.startDate,
      filters?.endDate
    );
    const statuses = filters?.includeDraft ? ['POSTED', 'DRAFT'] : ['POSTED'];

    const accounts = await prisma.chartOfAccount.findMany({
      where: {
        propertyId,
        ...(filters?.accountId && filters.accountId !== 'ALL'
          ? { id: filters.accountId }
          : {}),
      },
      orderBy: { code: 'asc' },
      include: {
        journalLines: {
          where: {
            journalEntry: {
              propertyId,
              status: { in: statuses },
              entryDate: { lte: endDate },
            },
          },
          include: {
            journalEntry: {
              select: {
                id: true,
                entryNumber: true,
                entryDate: true,
                description: true,
                reference: true,
                status: true,
              },
            },
          },
          orderBy: [{ journalEntry: { entryDate: 'asc' } }, { lineOrder: 'asc' }],
        },
      },
    });

    const ledgerAccounts = [];

    for (const acc of accounts) {
      const sign = acc.normalBalance === 'DEBIT' ? 1 : -1;
      let openingBalance = Number(acc.openingBalance || 0);
      const entries: Array<{
        id: string;
        entryDate: string;
        entryNumber: string;
        description: string;
        reference: string | null;
        status: string;
        memo: string | null;
        debit: number;
        credit: number;
        runningBalance: number;
      }> = [];

      let periodDebit = 0;
      let periodCredit = 0;

      for (const line of acc.journalLines) {
        const d = Number(line.debit);
        const c = Number(line.credit);
        const entryDate = new Date(line.journalEntry.entryDate);
        if (entryDate < startDate) {
          openingBalance += (d - c) * sign;
        }
      }

      let runningBalance = openingBalance;
      for (const line of acc.journalLines) {
        const entryDate = new Date(line.journalEntry.entryDate);
        if (entryDate < startDate || entryDate > endDate) continue;

        const d = Number(line.debit);
        const c = Number(line.credit);
        periodDebit += d;
        periodCredit += c;
        runningBalance += (d - c) * sign;

        entries.push({
          id: line.id,
          entryDate: entryDate.toISOString().slice(0, 10),
          entryNumber: line.journalEntry.entryNumber,
          description: line.journalEntry.description,
          reference: line.journalEntry.reference,
          status: line.journalEntry.status,
          memo: line.memo,
          debit: d,
          credit: c,
          runningBalance,
        });
      }

      if (
        !filters?.includeZero &&
        openingBalance === 0 &&
        periodDebit === 0 &&
        periodCredit === 0
      ) {
        continue;
      }

      ledgerAccounts.push({
        id: acc.id,
        code: acc.code,
        name: acc.name,
        accountType: acc.accountType,
        normalBalance: acc.normalBalance,
        openingBalance,
        periodDebit,
        periodCredit,
        endingBalance: runningBalance,
        entries,
      });
    }

    return {
      startDate: startStr,
      endDate: endStr,
      accounts: ledgerAccounts,
    };
  }

  // 6. TRIAL BALANCE (NERACA SALDO)
  async getTrialBalanceReport(
    propertyId: string,
    filters?: {
      startDate?: string;
      endDate?: string;
      includeDraft?: boolean;
      includeZero?: boolean;
    }
  ) {
    const { startDate, endDate, startStr, endStr } = this.getDateRange(
      filters?.startDate,
      filters?.endDate
    );
    const statuses = filters?.includeDraft ? ['POSTED', 'DRAFT'] : ['POSTED'];

    const accounts = await prisma.chartOfAccount.findMany({
      where: { propertyId },
      orderBy: { code: 'asc' },
      include: {
        journalLines: {
          where: {
            journalEntry: {
              propertyId,
              status: { in: statuses },
              entryDate: { lte: endDate },
            },
          },
          select: {
            debit: true,
            credit: true,
            journalEntry: { select: { entryDate: true } },
          },
        },
      },
    });

    const rows = [];
    const totals = {
      openingDebit: 0,
      openingCredit: 0,
      mutationDebit: 0,
      mutationCredit: 0,
      endingDebit: 0,
      endingCredit: 0,
    };

    for (const acc of accounts) {
      let netOpening =
        acc.normalBalance === 'DEBIT'
          ? Number(acc.openingBalance || 0)
          : -Number(acc.openingBalance || 0);
      let mutationDebit = 0;
      let mutationCredit = 0;

      for (const l of acc.journalLines) {
        const d = Number(l.debit);
        const c = Number(l.credit);
        const dt = new Date(l.journalEntry.entryDate);
        if (dt < startDate) {
          netOpening += d - c;
        } else if (dt <= endDate) {
          mutationDebit += d;
          mutationCredit += c;
        }
      }

      const netEnding = netOpening + (mutationDebit - mutationCredit);
      if (
        !filters?.includeZero &&
        netOpening === 0 &&
        mutationDebit === 0 &&
        mutationCredit === 0
      ) {
        continue;
      }

      const openingDebit = netOpening > 0 ? netOpening : 0;
      const openingCredit = netOpening < 0 ? Math.abs(netOpening) : 0;
      const endingDebit = netEnding > 0 ? netEnding : 0;
      const endingCredit = netEnding < 0 ? Math.abs(netEnding) : 0;

      totals.openingDebit += openingDebit;
      totals.openingCredit += openingCredit;
      totals.mutationDebit += mutationDebit;
      totals.mutationCredit += mutationCredit;
      totals.endingDebit += endingDebit;
      totals.endingCredit += endingCredit;

      rows.push({
        id: acc.id,
        code: acc.code,
        name: acc.name,
        accountType: acc.accountType,
        openingDebit,
        openingCredit,
        mutationDebit,
        mutationCredit,
        endingDebit,
        endingCredit,
      });
    }

    return {
      startDate: startStr,
      endDate: endStr,
      rows,
      totals,
    };
  }

  // 7. BALANCE SHEET (NERACA)
  async getBalanceSheetReport(
    propertyId: string,
    asOfDateStr?: string,
    includeDraft = false,
    includeZero = true
  ) {
    const asOfDate = asOfDateStr
      ? new Date(`${asOfDateStr}T23:59:59.999Z`)
      : new Date();
    const statuses = includeDraft ? ['POSTED', 'DRAFT'] : ['POSTED'];

    const accounts = await prisma.chartOfAccount.findMany({
      where: { propertyId },
      orderBy: { code: 'asc' },
      include: {
        journalLines: {
          where: {
            journalEntry: {
              propertyId,
              status: { in: statuses },
              entryDate: { lte: asOfDate },
            },
          },
          select: { debit: true, credit: true },
        },
      },
    });

    const assets: Array<{ id: string; code: string; name: string; accountType: string; balance: number }> = [];
    const liabilities: Array<{ id: string; code: string; name: string; accountType: string; balance: number }> = [];
    const equity: Array<{ id: string; code: string; name: string; accountType: string; balance: number }> = [];
    let retainedEarnings = 0;

    for (const acc of accounts) {
      let debit = 0;
      let credit = 0;
      for (const l of acc.journalLines) {
        debit += Number(l.debit);
        credit += Number(l.credit);
      }

      if (ASSET_TYPES.has(acc.accountType)) {
        const sign = acc.normalBalance === 'DEBIT' ? 1 : -1;
        const balance =
          acc.accountType === 'ACCUMULATED_DEPRECIATION'
            ? -(Number(acc.openingBalance || 0) + (credit - debit))
            : Number(acc.openingBalance || 0) * sign + (debit - credit);
        if (balance !== 0 || (includeZero && acc.isActive)) {
          assets.push({
            id: acc.id,
            code: acc.code,
            name: acc.name,
            accountType: acc.accountType,
            balance,
          });
        }
      } else if (LIABILITY_TYPES.has(acc.accountType)) {
        const balance = Number(acc.openingBalance || 0) + (credit - debit);
        if (balance !== 0 || (includeZero && acc.isActive)) {
          liabilities.push({
            id: acc.id,
            code: acc.code,
            name: acc.name,
            accountType: acc.accountType,
            balance,
          });
        }
      } else if (EQUITY_TYPES.has(acc.accountType)) {
        const balance = Number(acc.openingBalance || 0) + (credit - debit);
        if (balance !== 0 || (includeZero && acc.isActive)) {
          equity.push({
            id: acc.id,
            code: acc.code,
            name: acc.name,
            accountType: acc.accountType,
            balance,
          });
        }
      } else if (REVENUE_TYPES.has(acc.accountType)) {
        retainedEarnings += credit - debit;
      } else if (EXPENSE_TYPES.has(acc.accountType)) {
        retainedEarnings -= debit - credit;
      }
    }

    const totalAssets = assets.reduce((s, a) => s + a.balance, 0);
    const totalLiabilities = liabilities.reduce((s, l) => s + l.balance, 0);
    const totalEquityAccounts = equity.reduce((s, e) => s + e.balance, 0);
    const totalEquity = totalEquityAccounts + retainedEarnings;

    return {
      asOfDate: asOfDate.toISOString().slice(0, 10),
      assets,
      liabilities,
      equity,
      retainedEarnings,
      totalAssets,
      totalLiabilities,
      totalEquity,
      totalLiabilitiesAndEquity: totalLiabilities + totalEquity,
    };
  }

  // 8. CASH FLOW REPORT (ARUS KAS)
  async getCashFlowReport(
    propertyId: string,
    startDateStr?: string,
    endDateStr?: string,
    includeDraft = false
  ) {
    const { startDate, endDate, startStr, endStr } = this.getDateRange(startDateStr, endDateStr);
    const statuses = includeDraft ? ['POSTED', 'DRAFT'] : ['POSTED'];

    const cashAccounts = await prisma.chartOfAccount.findMany({
      where: { propertyId, accountType: 'CASH_BANK' },
      orderBy: { code: 'asc' },
      include: {
        journalLines: {
          where: {
            journalEntry: {
              propertyId,
              status: { in: statuses },
              entryDate: { lte: endDate },
            },
          },
          include: {
            journalEntry: {
              select: {
                entryDate: true,
                entryNumber: true,
                description: true,
                reference: true,
              },
            },
          },
          orderBy: [{ journalEntry: { entryDate: 'asc' } }],
        },
      },
    });

    let openingCash = 0;
    let totalInflow = 0;
    let totalOutflow = 0;

    const accountsSummary = [];
    const movements: Array<{
      id: string;
      entryDate: string;
      entryNumber: string;
      accountCode: string;
      accountName: string;
      description: string;
      inflow: number;
      outflow: number;
    }> = [];

    for (const acc of cashAccounts) {
      let accOpening = Number(acc.openingBalance || 0);
      let accInflow = 0;
      let accOutflow = 0;

      for (const l of acc.journalLines) {
        const d = Number(l.debit);
        const c = Number(l.credit);
        const dt = new Date(l.journalEntry.entryDate);
        if (dt < startDate) {
          accOpening += d - c;
        } else if (dt <= endDate) {
          accInflow += d;
          accOutflow += c;
          movements.push({
            id: l.id,
            entryDate: dt.toISOString().slice(0, 10),
            entryNumber: l.journalEntry.entryNumber,
            accountCode: acc.code,
            accountName: acc.name,
            description: l.memo || l.journalEntry.description,
            inflow: d,
            outflow: c,
          });
        }
      }

      openingCash += accOpening;
      totalInflow += accInflow;
      totalOutflow += accOutflow;

      accountsSummary.push({
        id: acc.id,
        code: acc.code,
        name: acc.name,
        openingBalance: accOpening,
        inflow: accInflow,
        outflow: accOutflow,
        endingBalance: accOpening + accInflow - accOutflow,
      });
    }

    movements.sort((a, b) => a.entryDate.localeCompare(b.entryDate));

    return {
      startDate: startStr,
      endDate: endStr,
      openingCash,
      totalInflow,
      totalOutflow,
      netCashFlow: totalInflow - totalOutflow,
      endingCash: openingCash + totalInflow - totalOutflow,
      accounts: accountsSummary,
      movements,
    };
  }
}
