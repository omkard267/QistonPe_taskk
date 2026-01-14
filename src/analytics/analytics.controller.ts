import { Controller, Get } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('vendor-outstanding')
  vendorOutstanding() {
    return this.analyticsService.vendorOutstanding();
  }

  @Get('payment-aging')
  paymentAging() {
    return this.analyticsService.paymentAging();
  }
}
