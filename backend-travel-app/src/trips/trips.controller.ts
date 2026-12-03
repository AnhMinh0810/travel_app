import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Request as ExpressRequest } from 'express';
import { JwtAuthGuard, SupabaseUser } from '../auth/jwt-auth.guard.js';
import { TripsService } from './trips.service.js';
import { CreateTripDto } from './dto/create-trip.dto.js';
import { CreateTripActivityDto } from './dto/create-trip-activity.dto.js';
import { ReorderTripActivitiesDto } from './dto/reorder-trip-activities.dto.js';
import { CreateJournalDto } from './dto/create-journal.dto.js';
import { CreateExpenseDto } from './dto/create-expense.dto.js';
import { InviteMemberDto } from './dto/invite-member.dto.js';
import { UpdateBudgetDto } from './dto/update-budget.dto.js';

@Controller('trips')
@UseGuards(JwtAuthGuard)
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  /**
   * POST /trips
   * Khởi tạo chuyến đi mới, tự động tính số ngày và sinh tương ứng các bản ghi trong trip_days
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Body() dto: CreateTripDto,
  ) {
    return this.tripsService.createTrip(
      req.user.sub,
      dto,
      req.user.email?.split('@')[0] || 'Du khách',
      req.user.email,
    );
  }

  /**
   * GET /trips
   * Lấy danh sách chuyến đi của user đang đăng nhập
   */
  @Get()
  findAll(@Request() req: ExpressRequest & { user: SupabaseUser }) {
    return this.tripsService.getTrips(req.user.sub, req.user.email);
  }

  /**
   * GET /trips/active-trip
   * Lấy chuyến đi mới nhất / đang diễn ra của user
   */
  @Get('active-trip')
  getActiveTrip(@Request() req: ExpressRequest & { user: SupabaseUser }) {
    return this.tripsService.getActiveTrip(req.user.sub);
  }

  /**
   * GET /trips/user/stats
   * [MỤC 6 - MỞ RỘNG]: Thống kê chuyến đi, check-in, bản đồ tỉnh thành và kho ảnh trải nghiệm
   */
  @Get('user/stats')
  getUserStats(@Request() req: ExpressRequest & { user: SupabaseUser }) {
    return this.tripsService.getUserStats(req.user.sub);
  }

  /**
   * PATCH /trips/user/extended-profile
   * [MỤC 6.1]: Cập nhật tiểu sử (bio), ảnh bìa (coverUrl), liên hệ (phone)
   */
  @Patch('user/extended-profile')
  updateExtendedProfile(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Body() body: { bio?: string; coverUrl?: string; phone?: string },
  ) {
    return this.tripsService.updateExtendedUserProfile(req.user.sub, body);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // [MỤC 3]: ĐÁNH GIÁ & REVIEW ĐỊA ĐIỂM (PLACE REVIEWS, TIPS & TAGS)
  // ──────────────────────────────────────────────────────────────────────────
  @Get('reviews/list')
  getPlaceReviews(
    @Query('placeName') placeName?: string,
    @Query('category') category?: string,
    @Query('tag') tag?: string,
  ) {
    return this.tripsService.getPlaceReviews({ placeName, category, tag });
  }

  @Post('reviews/create')
  @HttpCode(HttpStatus.CREATED)
  addPlaceReview(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Body()
    body: {
      place_name: string;
      category?: string;
      rating: number;
      comment: string;
      media_urls?: string[];
      tips?: { best_time?: string; ticket_price?: string; tips_note?: string };
      tags?: string[];
      user_name?: string;
    },
  ) {
    return this.tripsService.addPlaceReview(
      req.user.sub,
      body.user_name || req.user.email || 'Du khách',
      body,
    );
  }

  // ──────────────────────────────────────────────────────────────────────────
  // [MỤC 4]: TÌM KIẾM & KHÁM PHÁ LỊCH TRÌNH CÔNG KHAI, NEARBY & BOOKMARK
  // ──────────────────────────────────────────────────────────────────────────
  @Get('discover/list')
  discoverPublicTrips(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Query('search') search?: string,
    @Query('budgetRange') budgetRange?: string,
    @Query('durationRange') durationRange?: string,
    @Query('travelStyle') travelStyle?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    return this.tripsService.discoverPublicTrips(req.user.sub, {
      search,
      budgetRange,
      durationRange,
      travelStyle,
      lat: lat ? Number(lat) : undefined,
      lng: lng ? Number(lng) : undefined,
    });
  }

  @Get('bookmarks/list')
  getUserBookmarks(@Request() req: ExpressRequest & { user: SupabaseUser }) {
    return this.tripsService.getUserBookmarks(req.user.sub);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // [MỤC 5]: THEO DÕI (FOLLOW), BÌNH LUẬN & THÔNG BÁO (NOTIFICATIONS)
  // ──────────────────────────────────────────────────────────────────────────
  @Post('social/follow')
  toggleFollowUser(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Body() body: { target_user_id: string; target_user_name?: string; follower_name?: string },
  ) {
    return this.tripsService.toggleFollowUser(
      req.user.sub,
      body.follower_name || req.user.email || 'Du khách',
      body.target_user_id,
      body.target_user_name,
    );
  }

  @Post('comments/:commentId/like')
  toggleCommentLike(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('commentId') commentId: string,
  ) {
    return this.tripsService.toggleCommentLike(commentId, req.user.sub);
  }

  @Get('notifications/list')
  getNotifications(@Request() req: ExpressRequest & { user: SupabaseUser }) {
    return this.tripsService.getNotifications(req.user.sub);
  }

  @Post('notifications/:notifId/read')
  markNotificationRead(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('notifId') notifId: string,
  ) {
    return this.tripsService.markNotificationRead(notifId, req.user.sub);
  }

  /**
   * POST /trips/:id/clone
   * [MỤC 1.4]: Sao chép lịch trình công khai và tịnh tiến theo ngày khởi hành mới
   */
  @Post(':id/clone')
  @HttpCode(HttpStatus.CREATED)
  cloneTrip(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') id: string,
    @Body() body?: { start_date?: string },
  ) {
    return this.tripsService.cloneTrip(id, req.user.sub, body?.start_date);
  }

  @Put(':id/meta')
  updateTripMeta(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') id: string,
    @Body() body: { privacy?: 'PRIVATE' | 'FRIENDS' | 'PUBLIC'; travel_style?: string },
  ) {
    return this.tripsService.updateTripMeta(id, body, req.user.sub, req.user.email);
  }

  @Post(':id/bookmark')
  toggleBookmarkTrip(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') id: string,
    @Body() body?: { collection_name?: string },
  ) {
    return this.tripsService.toggleBookmarkTrip(req.user.sub, id, body?.collection_name);
  }

  @Post(':id/like')
  toggleTripLike(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') id: string,
    @Body() body?: { actor_name?: string },
  ) {
    return this.tripsService.toggleTripLike(id, req.user.sub, body?.actor_name || req.user.email);
  }

  @Get(':id/comments')
  getTripComments(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') id: string,
  ) {
    return this.tripsService.getTripComments(id, req.user.sub);
  }

  @Post(':id/comments')
  @HttpCode(HttpStatus.CREATED)
  addTripComment(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') id: string,
    @Body() body: { content: string; parent_comment_id?: string; user_name?: string },
  ) {
    return this.tripsService.addTripComment(
      id,
      req.user.sub,
      body.user_name || req.user.email || 'Du khách',
      body,
    );
  }

  /**
   * GET /trips/:id
   * Lấy chi tiết chuyến đi kèm các ngày và hoạt động
   */
  @Get(':id')
  findOne(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') id: string,
  ) {
    return this.tripsService.getTripById(id, req.user.sub, req.user.email);
  }

  /**
   * DELETE /trips/:id
   * Xóa chuyến đi trực tiếp khỏi hệ thống
   */
  @Delete(':id')
  deleteTrip(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') id: string,
  ) {
    return this.tripsService.deleteTrip(id, req.user.sub);
  }

  /**
   * POST /trips/days/:dayId/activities
   * Thêm một địa điểm vào ngày cụ thể
   */
  @Post('days/:dayId/activities')
  @HttpCode(HttpStatus.CREATED)
  addActivity(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('dayId') dayId: string,
    @Body() dto: CreateTripActivityDto,
  ) {
    return this.tripsService.addActivityToDay(dayId, req.user.sub, dto, req.user.email);
  }

  /**
   * PUT /trips/days/:dayId/reorder
   * Cập nhật thứ tự sau khi kéo thả / đổi vị trí
   */
  @Put('days/:dayId/reorder')
  reorderActivities(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('dayId') dayId: string,
    @Body() dto: ReorderTripActivitiesDto,
  ) {
    return this.tripsService.reorderActivities(dayId, req.user.sub, dto, req.user.email);
  }

  /**
   * PATCH /trips/activities/:activityId
   * Cập nhật thông tin một địa điểm trong lịch trình
   */
  @Patch('activities/:activityId')
  updateActivity(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('activityId') activityId: string,
    @Body() dto: CreateTripActivityDto,
  ) {
    return this.tripsService.updateActivity(activityId, req.user.sub, dto, req.user.email);
  }

  /**
   * DELETE /trips/activities/:activityId
   * Xóa một địa điểm khỏi lịch trình
   */
  @Delete('activities/:activityId')
  deleteActivity(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('activityId') activityId: string,
  ) {
    return this.tripsService.deleteActivity(activityId, req.user.sub, req.user.email);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // [MỤC 1.3]: GHIM CỐ ĐỊNH ĐỊA ĐIỂM KHI TỐI ƯU ĐƯỜNG ĐI
  // ──────────────────────────────────────────────────────────────────────────
  @Post('activities/:activityId/toggle-pin')
  togglePinActivity(@Param('activityId') activityId: string) {
    return this.tripsService.togglePinActivity(activityId);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // [MỤC 2 - CHÍNH]: CHECK-IN THỜI GIAN THỰC
  // ──────────────────────────────────────────────────────────────────────────
  @Post('activities/:activityId/check-in')
  checkInActivity(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('activityId') activityId: string,
    @Body() body?: { isVerified?: boolean },
  ) {
    return this.tripsService.checkInActivity(activityId, body?.isVerified, req.user.sub, req.user.email);
  }

  @Post('activities/:activityId/cancel-check-in')
  cancelCheckInActivity(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('activityId') activityId: string,
  ) {
    return this.tripsService.cancelCheckInActivity(activityId, req.user.sub, req.user.email);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // [MỤC 2 - MỞ RỘNG 1]: VIẾT NHẬT KÝ TRẢI NGHIỆM ĐÍNH KÈM HÌNH ẢNH
  // ──────────────────────────────────────────────────────────────────────────
  @Get('activities/:activityId/journals')
  getActivityJournals(@Param('activityId') activityId: string) {
    return this.tripsService.getActivityJournals(activityId);
  }

  @Post('activities/:activityId/journals')
  @HttpCode(HttpStatus.CREATED)
  addActivityJournal(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('activityId') activityId: string,
    @Body() dto: CreateJournalDto,
  ) {
    return this.tripsService.addActivityJournal(
      activityId,
      dto,
      req.user.sub,
      req.user.email?.split('@')[0] || 'Du khách',
      req.user.email,
    );
  }

  @Delete('journals/:journalId')
  deleteJournal(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('journalId') journalId: string,
  ) {
    return this.tripsService.deleteJournal(journalId, req.user.sub, req.user.email);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // [MỤC 2 - MỞ RỘNG 3]: QUẢN LÝ VÀ GHI NHẬN CHI PHÍ THỰC TẾ
  // ──────────────────────────────────────────────────────────────────────────
  @Get(':id/budget')
  getTripBudgetSummary(@Param('id') tripId: string) {
    return this.tripsService.getTripBudgetSummary(tripId);
  }

  @Put(':id/budget')
  updateTripBudget(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') tripId: string,
    @Body() dto: UpdateBudgetDto,
  ) {
    return this.tripsService.updateTripBudget(tripId, dto, req.user.sub, req.user.email);
  }

  @Get(':id/expenses')
  getTripExpenses(@Param('id') tripId: string) {
    return this.tripsService.getTripBudgetSummary(tripId);
  }

  @Post(':id/expenses')
  @HttpCode(HttpStatus.CREATED)
  addTripExpense(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') tripId: string,
    @Body() dto: CreateExpenseDto,
  ) {
    return this.tripsService.addTripExpense(tripId, dto, req.user.sub, req.user.email);
  }

  @Delete(':id/expenses/:expenseId')
  deleteTripExpense(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') tripId: string,
    @Param('expenseId') expenseId: string,
  ) {
    return this.tripsService.deleteTripExpense(tripId, expenseId, req.user.sub, req.user.email);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // [MỤC 1 - MỞ RỘNG 1]: LẬP LỊCH TRÌNH NHÓM THỜI GIAN THỰC (COLLABORATION)
  // ──────────────────────────────────────────────────────────────────────────
  @Get(':id/members')
  getTripMembers(@Param('id') tripId: string) {
    return this.tripsService.getTripMembers(tripId);
  }

  @Post(':id/members')
  @HttpCode(HttpStatus.CREATED)
  inviteTripMember(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') tripId: string,
    @Body() dto: InviteMemberDto,
  ) {
    return this.tripsService.inviteTripMember(tripId, dto, req.user.sub, req.user.email);
  }

  @Delete(':id/members/:memberId')
  removeTripMember(
    @Request() req: ExpressRequest & { user: SupabaseUser },
    @Param('id') tripId: string,
    @Param('memberId') memberId: string,
  ) {
    return this.tripsService.removeTripMember(tripId, memberId, req.user.sub, req.user.email);
  }
}
