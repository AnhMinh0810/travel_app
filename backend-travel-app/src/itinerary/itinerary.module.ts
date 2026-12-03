// ============================================================================
// itinerary.module.ts
// ============================================================================

import { Module } from '@nestjs/common';
import { ItineraryController } from './itinerary.controller.js';
import { ItineraryAlgorithmService } from './itinerary-algorithm.service.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [AuthModule],
  controllers: [ItineraryController],
  providers: [ItineraryAlgorithmService],
  exports: [ItineraryAlgorithmService],
})
export class ItineraryModule {}
