import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ReportsService } from './reports.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PropertyTenantGuard } from '../properties/guards/property-tenant.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { Permissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentPropertyId } from '../properties/decorators/current-property.decorator.js';
import { PermissionCode } from '@hospitality/shared-types';

@Controller('reports')
@UseGuards(JwtAuthGuard, PropertyTenantGuard, RolesGuard, PermissionsGuard)
@Permissions(PermissionCode.REPORTS_VIEW)
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reportsService: ReportsService) {}

  @Get('daily-manager')
  async getDailyManagerReport(
    @CurrentPropertyId() propertyId: string,
    @Query('date') date?: string,
    @Query('source') source?: string
  ) {
    return this.reportsService.getDailyManagerReport(propertyId, date, source);
  }

  @Get('transaction-type')
  async getTransactionTypeReport(
    @CurrentPropertyId() propertyId: string,
    @Query('date') date?: string,
    @Query('paymentMethod') paymentMethod?: string
  ) {
    return this.reportsService.getTransactionTypeReport(propertyId, date, paymentMethod);
  }

  @Get('reservations')
  async getReservationsReport(
    @CurrentPropertyId() propertyId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('status') status?: string,
    @Query('source') source?: string,
    @Query('roomTypeId') roomTypeId?: string,
    @Query('search') search?: string
  ) {
    return this.reportsService.getReservationsReport(propertyId, {
      startDate,
      endDate,
      status,
      source,
      roomTypeId,
      search,
    });
  }

  @Get('profit-loss')
  async getProfitLossReport(
    @CurrentPropertyId() propertyId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('includeZero') includeZero?: string,
    @Query('includeDraft') includeDraft?: string
  ) {
    return this.reportsService.getProfitLossReport(
      propertyId,
      startDate,
      endDate,
      includeZero !== 'false',
      includeDraft === 'true'
    );
  }

  @Get('general-ledger')
  async getGeneralLedgerReport(
    @CurrentPropertyId() propertyId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('accountId') accountId?: string,
    @Query('includeZero') includeZero?: string,
    @Query('includeDraft') includeDraft?: string
  ) {
    return this.reportsService.getGeneralLedgerReport(propertyId, {
      startDate,
      endDate,
      accountId,
      includeZero: includeZero === 'true',
      includeDraft: includeDraft === 'true',
    });
  }

  @Get('trial-balance')
  async getTrialBalanceReport(
    @CurrentPropertyId() propertyId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('includeZero') includeZero?: string,
    @Query('includeDraft') includeDraft?: string
  ) {
    return this.reportsService.getTrialBalanceReport(propertyId, {
      startDate,
      endDate,
      includeZero: includeZero !== 'false',
      includeDraft: includeDraft === 'true',
    });
  }

  @Get('balance-sheet')
  async getBalanceSheetReport(
    @CurrentPropertyId() propertyId: string,
    @Query('asOfDate') asOfDate?: string,
    @Query('includeZero') includeZero?: string,
    @Query('includeDraft') includeDraft?: string
  ) {
    return this.reportsService.getBalanceSheetReport(
      propertyId,
      asOfDate,
      includeDraft === 'true',
      includeZero !== 'false'
    );
  }

  @Get('cash-flow')
  async getCashFlowReport(
    @CurrentPropertyId() propertyId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('includeDraft') includeDraft?: string
  ) {
    return this.reportsService.getCashFlowReport(
      propertyId,
      startDate,
      endDate,
      includeDraft === 'true'
    );
  }
}
