import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { TripsService } from './trips.service.js';

@Controller('destinations')
@UseGuards(JwtAuthGuard)
export class DestinationsController {
  constructor(private readonly tripsService: TripsService) {}

  /**
   * GET /destinations?search=...
   * Tìm kiếm các địa điểm có sẵn trong CSDL
   */
  @Get()
  searchDestinations(@Query('search') search?: string) {
    return this.tripsService.searchDestinations(search);
  }
}
