import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionGuard } from '../auth/permission.guard';
import { RequirePermission } from '../auth/require-permission.decorator';
import { DecidePaymentDto } from './dto/decide-payment.dto';
import { SubmitPaymentDto } from './dto/submit-payment.dto';
import { PaymentsService } from './payments.service';

interface AuthRequest extends Request { user: { sub: string }; }

@Controller('societies/:societyId')
@UseGuards(JwtAuthGuard, PermissionGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('my/contributions')
  @RequirePermission('payments.submit')
  myContributions(@Param('societyId') societyId: string, @Req() request: AuthRequest) {
    return this.payments.myContributions(societyId, request.user.sub);
  }

  @Post('contributions/:contributionId/payments')
  @RequirePermission('payments.submit')
  submit(
    @Param('societyId') societyId: string,
    @Param('contributionId') contributionId: string,
    @Req() request: AuthRequest,
    @Body() dto: SubmitPaymentDto,
  ) {
    return this.payments.submit(societyId, contributionId, request.user.sub, dto);
  }

  @Get('payments/dashboard')
  @RequirePermission('ledger.read')
  dashboard(@Param('societyId') societyId: string) {
    return this.payments.dashboard(societyId);
  }

  @Get('contributions/ledger')
  @RequirePermission('ledger.read')
  ledger(@Param('societyId') societyId: string, @Query('eventId') eventId?: string) {
    return this.payments.ledger(societyId, eventId);
  }

  @Get('payments/:paymentId/receipt')
  @RequirePermission('payments.verify')
  receiptForTreasurer(
    @Param('societyId') societyId: string,
    @Param('paymentId') paymentId: string,
    @Req() request: AuthRequest,
  ) {
    return this.payments.receipt(societyId, paymentId, request.user.sub, true);
  }

  @Get('my/payments/:paymentId/receipt')
  @RequirePermission('payments.submit')
  myReceipt(
    @Param('societyId') societyId: string,
    @Param('paymentId') paymentId: string,
    @Req() request: AuthRequest,
  ) {
    return this.payments.receipt(societyId, paymentId, request.user.sub);
  }

  @Get('payments')
  @RequirePermission('payments.verify')
  list(@Param('societyId') societyId: string, @Query('status') status?: string) {
    return this.payments.list(societyId, status);
  }

  @Patch('payments/:paymentId/decision')
  @RequirePermission('payments.verify')
  decide(
    @Param('societyId') societyId: string,
    @Param('paymentId') paymentId: string,
    @Req() request: AuthRequest,
    @Body() dto: DecidePaymentDto,
  ) {
    return this.payments.decide(societyId, paymentId, request.user.sub, dto);
  }
}
