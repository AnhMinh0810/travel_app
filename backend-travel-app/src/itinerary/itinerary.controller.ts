// ============================================================================
// itinerary.controller.ts
// REST API endpoints cho chức năng lập lịch trình tự động
// ============================================================================

import { Body, Controller, Post, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ItineraryAlgorithmService } from './itinerary-algorithm.service.js';
import { GenerateItineraryDto } from './itinerary-algorithm.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

@Controller('itinerary')
@UseGuards(JwtAuthGuard)
export class ItineraryController {
  constructor(private readonly itineraryService: ItineraryAlgorithmService) {}

  /**
   * POST /itinerary/generate
   *
   * Nhận danh sách địa điểm và tham số → Trả về lịch trình được tối ưu.
   *
   * Thuật toán:
   *   1. K-Means Clustering (Haversine) → phân nhóm theo ngày
   *   2. Nearest Neighbor TSP + 2-Opt Swap → tối ưu thứ tự tham quan
   *   3. Greedy Time-Slot Allocation → gán mốc giờ cụ thể
   */
  @Post('generate')
  @HttpCode(HttpStatus.OK)
  generate(@Body() dto: GenerateItineraryDto) {
    return this.itineraryService.generateItinerary(dto);
  }
}
