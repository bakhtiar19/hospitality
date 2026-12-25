import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { FinanceService } from './finance.service.js';
import {
  CreateCoaDto,
  CreateJournalEntryDto,
  ImportCoaDto,
  UpdateCoaDto,
  UpdateJournalEntryDto,
} from './finance.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PropertyTenantGuard } from '../properties/guards/property-tenant.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { Permissions } from '../auth/decorators/permissions.decorator.js';
import { CurrentPropertyId } from '../properties/decorators/current-property.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { PermissionCode, UserPayload } from '@hospitality/shared-types';

@Controller('finance')
@UseGuards(JwtAuthGuard, PropertyTenantGuard, RolesGuard, PermissionsGuard)
@Permissions(PermissionCode.FINANCE_VIEW)
export class FinanceController {
  constructor(
    @Inject(FinanceService) private readonly financeService: FinanceService
  ) {}

  // ====================================================
  // CHART OF ACCOUNTS (COA)
  // ====================================================

  @Get('coa')
  async listCoa(
    @CurrentPropertyId() propertyId: string,
    @Query('search') search?: string,
    @Query('accountType') accountType?: string,
    @Query('includeInactive') includeInactive?: string
  ) {
    return this.financeService.listCoa(
      propertyId,
      search,
      accountType,
      includeInactive !== 'false'
    );
  }

  @Post('coa')
  async createCoa(@CurrentPropertyId() propertyId: string, @Body() dto: CreateCoaDto) {
    return this.financeService.createCoa(propertyId, dto);
  }

  @Post('coa/import')
  async importCoa(@CurrentPropertyId() propertyId: string, @Body() dto: ImportCoaDto) {
    return this.financeService.importCoa(propertyId, dto);
  }

  @Put('coa/:id')
  async updateCoa(
    @CurrentPropertyId() propertyId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCoaDto
  ) {
    return this.financeService.updateCoa(propertyId, id, dto);
  }

  @Delete('coa/:id')
  async deleteCoa(@CurrentPropertyId() propertyId: string, @Param('id') id: string) {
    return this.financeService.deleteCoa(propertyId, id);
  }

  // ====================================================
  // MANUAL JOURNAL ENTRIES (JURNAL UMUM)
  // ====================================================

  @Get('journals')
  async listJournals(
    @CurrentPropertyId() propertyId: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    return this.financeService.listJournals(propertyId, {
      status,
      search,
      startDate,
      endDate,
    });
  }

  @Get('journals/:id')
  async getJournal(@CurrentPropertyId() propertyId: string, @Param('id') id: string) {
    return this.financeService.getJournal(propertyId, id);
  }

  @Post('journals')
  async createJournal(
    @CurrentPropertyId() propertyId: string,
    @CurrentUser() user: UserPayload,
    @Body() dto: CreateJournalEntryDto
  ) {
    return this.financeService.createJournal(propertyId, user.sub, dto);
  }

  @Put('journals/:id')
  async updateJournal(
    @CurrentPropertyId() propertyId: string,
    @Param('id') id: string,
    @Body() dto: UpdateJournalEntryDto
  ) {
    return this.financeService.updateJournal(propertyId, id, dto);
  }

  @Post('journals/:id/post')
  async postJournal(@CurrentPropertyId() propertyId: string, @Param('id') id: string) {
    return this.financeService.postJournal(propertyId, id);
  }

  @Post('journals/:id/void')
  async voidJournal(@CurrentPropertyId() propertyId: string, @Param('id') id: string) {
    return this.financeService.voidJournal(propertyId, id);
  }

  @Delete('journals/:id')
  async deleteJournal(@CurrentPropertyId() propertyId: string, @Param('id') id: string) {
    return this.financeService.deleteJournal(propertyId, id);
  }
}
