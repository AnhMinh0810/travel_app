import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TripsController } from './trips.controller.js';
import { DestinationsController } from './destinations.controller.js';
import { TripsService } from './trips.service.js';

/**
 * TripsModule — Khởi tạo, chỉnh sửa và quản lý lịch trình chuyến đi cá nhân
 * - POST /trips: Khởi tạo chuyến đi và tự động sinh trip_days
 * - GET /trips: Danh sách chuyến đi
 * - GET /trips/:id: Chi tiết chuyến đi, ngày và hoạt động (order_index ASC)
 * - POST /trips/days/:dayId/activities: Thêm điểm đến / hoạt động
 * - PUT /trips/days/:dayId/reorder: Cập nhật lại thứ tự sau khi kéo thả
 * - DELETE /trips/activities/:activityId: Xóa hoạt động khỏi lịch trình
 * - GET /destinations: Tìm kiếm địa điểm
 */
@Module({
  imports: [AuthModule],
  controllers: [TripsController, DestinationsController],
  providers: [TripsService],
  exports: [TripsService],
})
export class TripsModule {}
