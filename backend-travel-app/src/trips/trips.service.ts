import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service.js';
import { CreateTripDto } from './dto/create-trip.dto.js';
import { CreateTripActivityDto } from './dto/create-trip-activity.dto.js';
import { ReorderTripActivitiesDto } from './dto/reorder-trip-activities.dto.js';
import { CreateJournalDto } from './dto/create-journal.dto.js';
import { CreateExpenseDto } from './dto/create-expense.dto.js';
import { InviteMemberDto, TripMemberRole } from './dto/invite-member.dto.js';
import { UpdateBudgetDto } from './dto/update-budget.dto.js';

function removeVietnameseTones(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function formatCategoryTitleCase(cat?: string): string {
  if (!cat) return 'Tham quan';
  const c = cat.trim().toLowerCase();
  const map: Record<string, string> = {
    'tham quan': 'Tham quan',
    'ẩm thực': 'Ẩm thực',
    'mua sắm': 'Mua sắm',
    'cà phê': 'Cà phê',
    'cafe': 'Cà phê',
    'coffee': 'Cà phê',
    'lưu trú': 'Lưu trú',
    'khách sạn': 'Lưu trú',
    'hotel': 'Lưu trú',
    'check-in': 'Check-in',
    'checkin': 'Check-in',
    'giải trí': 'Giải trí',
  };
  return map[c] || cat.charAt(0).toUpperCase() + cat.slice(1).toLowerCase();
}

const LANDMARK_KEYWORDS = [
  'pho co', 'hoi an', 'cau rong', 'ba na', 'son tra', 'linh ung', 'my khe',
  'ngu hanh son', 'hai van', 'suoi mo', 'xuan huong', 'lam vien', 'chua ',
  'thac ', 'bai bien', 'bao tang',
];
const SHOPPING_KEYWORDS = [
  'cho han', 'cho dem', 'cho con', 'sieu thi', 'vincom', 'lotte', 'aeon', 'market', 'mall', 'mua sắm',
];
const CAFE_KEYWORDS = ['cà phê', 'cafe', 'coffee', 'trà sữa'];
const STAY_KEYWORDS = ['khách sạn', 'hotel', 'homestay', 'resort', 'villa', 'hostel', 'nhà nghỉ'];
const FOOD_KEYWORDS = [
  'bếp trang', 'mì quảng', 'nhà hàng', 'quán ăn', 'quán nhậu', 'tiệm ăn',
  'cơm gà', 'cơm niêu', 'cơm tấm', 'phở ', 'quán phở', 'bún bò', 'bún chả',
  'bún đậu', 'bún mắm', 'bún riêu', 'bánh mì', 'bánh xèo', 'bánh tráng',
  'hải sản', 'lẩu', 'nướng', 'buffet', 'ẩm thực', 'food', 'restaurant',
];

function inferCategory(name?: string, existingCategory?: string): string {
  const n = (name || '').toLowerCase();
  const norm = removeVietnameseTones(name || '');

  if ((n.includes('phố cổ') || norm.includes('pho co') || norm.includes('hoi an')) && existingCategory?.toUpperCase() === 'ẨM THỰC') {
    return 'Tham quan';
  }
  if (existingCategory && existingCategory !== 'TỰ NHẬP' && existingCategory.trim()) {
    return formatCategoryTitleCase(existingCategory);
  }
  if (!name) return 'Tham quan';

  if (LANDMARK_KEYWORDS.some((kw) => norm.includes(kw))) return 'Tham quan';
  if (SHOPPING_KEYWORDS.some((kw) => norm.includes(kw) || n.includes(kw))) return 'Mua sắm';
  if (CAFE_KEYWORDS.some((kw) => n.includes(kw))) return 'Cà phê';
  if (STAY_KEYWORDS.some((kw) => n.includes(kw))) return 'Lưu trú';
  if (FOOD_KEYWORDS.some((kw) => n.includes(kw))) return 'Ẩm thực';

  return 'Tham quan';
}

function mapCategoryToExpenseType(cat?: string): string {
  const catStr = (cat || '').toLowerCase();
  if (catStr.includes('ăn') || catStr.includes('ẩm thực') || catStr.includes('cà phê')) {
    return 'FOOD';
  }
  if (catStr.includes('di chuyển') || catStr.includes('xe')) {
    return 'TRANSPORT';
  }
  if (catStr.includes('lưu trú') || catStr.includes('khách sạn')) {
    return 'ACCOMMODATION';
  }
  if (catStr.includes('mua sắm')) {
    return 'OTHER';
  }
  return 'TICKET';
}

@Injectable()
export class TripsService {
  constructor(private readonly supabaseService: SupabaseService) {}

  private throwIfError(error: { message: string } | null): void {
    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // HELPER KIỂM TRA QUYỀN HẠN TRÊN CHUYẾN ĐI (OWNER / EDITOR / VIEWER)
  // ──────────────────────────────────────────────────────────────────────────
  private async getUserTripRole(
    tripOwnerId: string,
    tripId: string,
    userId: string,
    userEmail?: string,
  ): Promise<'OWNER' | 'EDITOR' | 'VIEWER'> {
    if (tripOwnerId === userId) return 'OWNER';
    const normalizedEmail = userEmail?.toLowerCase().trim();
    if (normalizedEmail) {
      const supabase = this.supabaseService.getClient();
      const { data: member } = await supabase
        .from('trip_members')
        .select('role')
        .eq('trip_id', tripId)
        .ilike('email', normalizedEmail)
        .maybeSingle();

      if (member) {
        return member.role === 'EDITOR' ? 'EDITOR' : 'VIEWER';
      }
    }
    return 'VIEWER';
  }

  private async assertCanEditTrip(
    tripId: string,
    userId: string,
    userEmail?: string,
  ): Promise<'OWNER' | 'EDITOR'> {
    const supabase = this.supabaseService.getClient();
    const { data: trip, error } = await supabase
      .from('trips')
      .select('id, user_id')
      .eq('id', tripId)
      .maybeSingle();

    this.throwIfError(error);
    if (!trip) {
      throw new NotFoundException('Không tìm thấy chuyến đi yêu cầu.');
    }

    const role = await this.getUserTripRole(trip.user_id, tripId, userId, userEmail);
    if (role === 'VIEWER') {
      throw new ForbiddenException(
        'Bạn đang ở chế độ Chỉ xem (Viewer), không có quyền chỉnh sửa hoặc thay đổi nội dung chuyến đi này.',
      );
    }
    return role;
  }

  private async assertCanEditDay(
    dayId: string,
    userId: string,
    userEmail?: string,
  ): Promise<'OWNER' | 'EDITOR'> {
    const supabase = this.supabaseService.getClient();
    const { data: day, error } = await supabase
      .from('trip_days')
      .select('id, trip_id')
      .eq('id', dayId)
      .maybeSingle();

    this.throwIfError(error);
    if (!day) {
      throw new NotFoundException('Không tìm thấy ngày trong lịch trình.');
    }
    return this.assertCanEditTrip(day.trip_id, userId, userEmail);
  }

  private async assertCanEditActivity(
    activityId: string,
    userId: string,
    userEmail?: string,
  ): Promise<'OWNER' | 'EDITOR'> {
    const supabase = this.supabaseService.getClient();
    const { data: act, error } = await supabase
      .from('trip_activities')
      .select('id, trip_days!inner(trip_id)')
      .eq('id', activityId)
      .maybeSingle();

    this.throwIfError(error);
    if (!act) {
      throw new NotFoundException('Không tìm thấy hoạt động yêu cầu.');
    }
    const tripId = (act as any).trip_days?.trip_id;
    return this.assertCanEditTrip(tripId, userId, userEmail);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 1. TẠO CHUYẾN ĐI MỚI + TỰ ĐỘNG SINH CÁC NGÀY (TRIP_DAYS)
  // ──────────────────────────────────────────────────────────────────────────
  async createTrip(userId: string, dto: CreateTripDto, authorName?: string, authorEmail?: string) {
    const supabase = this.supabaseService.getClient();

    const startDate = new Date(dto.start_date + 'T00:00:00Z');
    const endDate = new Date(dto.end_date + 'T00:00:00Z');

    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      throw new BadRequestException('Định dạng ngày không hợp lệ (YYYY-MM-DD).');
    }

    if (endDate < startDate) {
      throw new BadRequestException(
        'end_date phải diễn ra cùng hoặc sau start_date.',
      );
    }

    const initBudget =
      dto.estimated_budget && dto.estimated_budget > 0
        ? Number(dto.estimated_budget)
        : 5000000;
    const initStyle = dto.travel_style || 'Nghỉ dưỡng';
    const initPrivacy = (dto.privacy as 'PRIVATE' | 'FRIENDS' | 'PUBLIC') || 'PUBLIC';

    // 1. Thêm bản ghi vào bảng trips
    const { data: trip, error: tripError } = await supabase
      .from('trips')
      .insert({
        user_id: userId,
        title: dto.title,
        description: dto.description || null,
        start_date: dto.start_date,
        end_date: dto.end_date,
        estimated_budget: initBudget,
        privacy: initPrivacy,
        travel_style: initStyle,
        author_name: authorName || 'Du khách',
        author_email: authorEmail || '',
        clone_count: 0,
      })
      .select('*')
      .single();

    this.throwIfError(tripError);
    if (!trip) {
      throw new HttpException(
        'Không thể khởi tạo chuyến đi.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    // 2. Tự động tính số ngày và chèn tương ứng các bản ghi vào trip_days
    const msPerDay = 1000 * 60 * 60 * 24;
    const totalDays =
      Math.round((endDate.getTime() - startDate.getTime()) / msPerDay) + 1;

    const tripDaysPayload: Array<{
      trip_id: string;
      day_number: number;
      date: string;
    }> = [];

    for (let i = 0; i < totalDays; i++) {
      const current = new Date(startDate.getTime() + i * msPerDay);
      const yyyy = current.getUTCFullYear();
      const mm = String(current.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(current.getUTCDate()).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;

      tripDaysPayload.push({
        trip_id: trip.id,
        day_number: i + 1,
        date: dateStr,
      });
    }

    const { data: tripDays, error: daysError } = await supabase
      .from('trip_days')
      .insert(tripDaysPayload)
      .select('*')
      .order('day_number', { ascending: true });

    this.throwIfError(daysError);

    return {
      ...trip,
      estimated_budget: Number(trip.estimated_budget ?? initBudget),
      travel_style: trip.travel_style || initStyle,
      privacy: trip.privacy || initPrivacy,
      trip_days: tripDays || [],
    };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 2. LẤY DANH SÁCH CHUYẾN ĐI CỦA USER ĐANG ĐĂNG NHẬP (BAO GỒM CHUYẾN ĐƯỢC CHIA SẺ)
  // ──────────────────────────────────────────────────────────────────────────
  async getTrips(userId: string, userEmail?: string) {
    const supabase = this.supabaseService.getClient();

    // Tìm các trip_id mà user được mời tham gia (theo email) trong bảng trip_members
    const normalizedEmail = userEmail?.toLowerCase().trim();
    const memberRoleByTrip: Record<string, string> = {};
    if (normalizedEmail) {
      const { data: memberships, error: memError } = await supabase
        .from('trip_members')
        .select('trip_id, role')
        .ilike('email', normalizedEmail);

      this.throwIfError(memError);
      (memberships || []).forEach((m: any) => {
        memberRoleByTrip[m.trip_id] = m.role;
      });
    }
    const sharedTripIds = Object.keys(memberRoleByTrip);

    let query = supabase
      .from('trips')
      .select(
        `
        *,
        trip_days (
          id,
          day_number,
          date
        ),
        trip_likes (
          user_id
        )
      `,
      );

    if (sharedTripIds.length > 0) {
      query = query.or(`user_id.eq.${userId},id.in.(${sharedTripIds.join(',')})`);
    } else {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    this.throwIfError(error);

    return (data || []).map((t: any) => {
      const likes: string[] = (t.trip_likes || []).map((l: any) => l.user_id);
      const myRole = t.user_id === userId ? 'OWNER' : memberRoleByTrip[t.id] || 'VIEWER';
      const { trip_likes: _likes, ...rest } = t;
      return {
        ...rest,
        estimated_budget: Number(t.estimated_budget ?? 5000000),
        privacy: t.privacy || 'PUBLIC',
        travel_style: t.travel_style || 'Nghỉ dưỡng',
        likes_count: likes.length,
        is_liked: likes.includes(userId),
        my_role: myRole,
      };
    });
  }

  // ──────────────────────────────────────────────────────────────────────────
  // XÓA CHUYẾN ĐI (DELETE /trips/:id)
  // ──────────────────────────────────────────────────────────────────────────
  async deleteTrip(tripId: string, userId: string) {
    const supabase = this.supabaseService.getClient();

    const { data: trip, error: tripFindError } = await supabase
      .from('trips')
      .select('id, user_id')
      .eq('id', tripId)
      .maybeSingle();

    this.throwIfError(tripFindError);
    if (!trip) {
      throw new NotFoundException('Không tìm thấy chuyến đi yêu cầu.');
    }

    if (trip.user_id !== userId) {
      throw new ForbiddenException('Bạn không có quyền xóa chuyến đi này.');
    }

    // Xóa chuyến đi (ON DELETE CASCADE tự động xóa trip_days, trip_activities,
    // trip_journals, trip_expenses, trip_members, trip_bookmarks, trip_likes, trip_comments, notifications)
    const { error: tripDelError } = await supabase
      .from('trips')
      .delete()
      .eq('id', tripId)
      .eq('user_id', userId);
    this.throwIfError(tripDelError);

    return {
      message: 'Xóa chuyến đi thành công.',
      id: tripId,
    };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 3. LẤY CHI TIẾT MỘT CHUYẾN ĐI (kèm Check-in, Journals, Budget, Members)
  // ──────────────────────────────────────────────────────────────────────────
  async getTripById(id: string, userId: string, userEmail?: string) {
    const supabase = this.supabaseService.getClient();

    const [
      tripRes,
      expensesRes,
      membersRes,
      likesRes,
      commentsRes,
      bookmarkRes,
    ] = await Promise.all([
      supabase
        .from('trips')
        .select(
          `
          *,
          trip_days (
            id,
            day_number,
            date,
            trip_activities (
              id,
              start_time,
              order_index,
              note,
              category,
              cost,
              is_pinned,
              checked_in_at,
              is_verified_checkin,
              destinations (
                id,
                name,
                address,
                latitude,
                longitude,
                is_custom,
                category
              ),
              trip_journals (
                id,
                activity_id,
                content,
                media_urls,
                created_at
              )
            )
          )
        `,
        )
        .eq('id', id)
        .maybeSingle(),
      supabase
        .from('trip_expenses')
        .select('*')
        .eq('trip_id', id)
        .order('created_at', { ascending: false }),
      supabase
        .from('trip_members')
        .select('*')
        .eq('trip_id', id)
        .order('created_at', { ascending: true }),
      supabase
        .from('trip_likes')
        .select('user_id')
        .eq('trip_id', id),
      supabase
        .from('trip_comments')
        .select('id', { count: 'exact', head: true })
        .eq('trip_id', id),
      supabase
        .from('trip_bookmarks')
        .select('id')
        .eq('trip_id', id)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

    this.throwIfError(tripRes.error);
    this.throwIfError(expensesRes.error);
    this.throwIfError(membersRes.error);
    this.throwIfError(likesRes.error);

    const trip: any = tripRes.data;
    if (!trip) {
      throw new NotFoundException('Không tìm thấy chuyến đi yêu cầu.');
    }

    // Sắp xếp ngày tăng dần và hoạt động trong ngày theo order_index ASC
    if (trip.trip_days && Array.isArray(trip.trip_days)) {
      trip.trip_days.sort((a: any, b: any) => a.day_number - b.day_number);
      trip.trip_days.forEach((day: any) => {
        if (day.trip_activities && Array.isArray(day.trip_activities)) {
          day.trip_activities.sort(
            (a: any, b: any) => a.order_index - b.order_index,
          );

          day.trip_activities = day.trip_activities.map((act: any) => {
            const destName = act.destinations?.name || '';
            const category = inferCategory(
              destName,
              act.category || act.destinations?.category,
            );
            const enrichedDest = act.destinations
              ? { ...act.destinations, category }
              : null;

            const journals = (act.trip_journals || []).sort(
              (a: any, b: any) =>
                new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
            );

            const { trip_journals: _tj, ...actRest } = act;

            return {
              ...actRest,
              cost: act.cost !== null && act.cost !== undefined ? Number(act.cost) : null,
              is_pinned: !!act.is_pinned,
              is_verified_checkin: !!act.is_verified_checkin,
              destinations: enrichedDest,
              is_completed: !!act.checked_in_at,
              checked_in_at: act.checked_in_at || null,
              journals,
            };
          });
        }
      });
    }

    const tripExpenses = (expensesRes.data || []).map((e: any) => ({
      ...e,
      amount: Number(e.amount || 0),
    }));
    const tripMembers = membersRes.data || [];
    const likes: string[] = (likesRes.data || []).map((l: any) => l.user_id);
    const commentsCount = commentsRes.count || 0;
    const isBookmarked = !!bookmarkRes.data;

    let myRole: 'OWNER' | 'EDITOR' | 'VIEWER' = 'VIEWER';
    if (trip.user_id === userId) {
      myRole = 'OWNER';
    } else if (userEmail) {
      const normEmail = userEmail.toLowerCase().trim();
      const matched = tripMembers.find(
        (m: any) => m.email?.toLowerCase().trim() === normEmail,
      );
      if (matched) {
        myRole = matched.role === 'EDITOR' ? 'EDITOR' : 'VIEWER';
      }
    }

    return {
      ...trip,
      my_role: myRole,
      estimated_budget: Number(trip.estimated_budget ?? 5000000),
      privacy: trip.privacy || 'PUBLIC',
      travel_style: trip.travel_style || 'Nghỉ dưỡng',
      author_name: trip.author_name || 'Du khách',
      likes_count: likes.length,
      is_liked: likes.includes(userId),
      comments_count: commentsCount,
      is_bookmarked: isBookmarked,
      expenses: tripExpenses,
      members: tripMembers,
    };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 4. THÊM MỘT ĐỊA ĐIỂM VÀO NGÀY CỤ THỂ
  // ──────────────────────────────────────────────────────────────────────────
  async addActivityToDay(
    dayId: string,
    userId: string,
    dto: CreateTripActivityDto,
    userEmail?: string,
  ) {
    await this.assertCanEditDay(dayId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    const { data: dayRecord, error: dayError } = await supabase
      .from('trip_days')
      .select('id, trip_id, trips!inner(user_id)')
      .eq('id', dayId)
      .maybeSingle();

    this.throwIfError(dayError);
    if (!dayRecord) {
      throw new NotFoundException('Không tìm thấy ngày trong lịch trình.');
    }

    let finalDestinationId = dto.destination_id || null;
    let initialCat = dto.custom_destination?.category;

    if (dto.custom_destination) {
      const destCat = inferCategory(
        dto.custom_destination.name,
        dto.custom_destination.category,
      );
      initialCat = destCat;
      const { data: customDest, error: destError } = await supabase
        .from('destinations')
        .insert({
          name: dto.custom_destination.name,
          address: dto.custom_destination.address || null,
          latitude: dto.custom_destination.latitude,
          longitude: dto.custom_destination.longitude,
          is_custom: true,
          category: destCat,
        })
        .select('*')
        .single();

      this.throwIfError(destError);
      finalDestinationId = customDest?.id || null;
    }

    if (!finalDestinationId) {
      throw new BadRequestException(
        'Vui lòng cung cấp destination_id hoặc thông tin custom_destination.',
      );
    }

    let finalOrderIndex = dto.order_index;
    if (finalOrderIndex === undefined || finalOrderIndex === null) {
      const { data: lastActivity } = await supabase
        .from('trip_activities')
        .select('order_index')
        .eq('trip_day_id', dayId)
        .order('order_index', { ascending: false })
        .limit(1)
        .maybeSingle();

      finalOrderIndex =
        lastActivity?.order_index !== undefined
          ? lastActivity.order_index + 1
          : 0;
    }

    const numericCost = dto.cost && Number(dto.cost) > 0 ? Number(dto.cost) : null;

    const { data: activity, error: actError } = await supabase
      .from('trip_activities')
      .insert({
        trip_day_id: dayId,
        destination_id: finalDestinationId,
        start_time: dto.start_time || null,
        order_index: finalOrderIndex,
        note: dto.note || null,
        category: initialCat ? formatCategoryTitleCase(initialCat) : null,
        cost: numericCost,
      })
      .select(`*, destinations (*)`)
      .single();

    this.throwIfError(actError);

    const destName = dto.custom_destination?.name || activity?.destinations?.name || '';
    const finalCat = inferCategory(
      destName,
      initialCat || activity?.destinations?.category,
    );

    if (activity?.id && activity.category !== finalCat) {
      await supabase
        .from('trip_activities')
        .update({ category: finalCat })
        .eq('id', activity.id);
    }

    // Tự động ghi nhận khoản chi tương ứng nếu có chi phí dự kiến
    if (numericCost && activity?.id && dayRecord?.trip_id) {
      const expCat = mapCategoryToExpenseType(finalCat || dto.custom_destination?.category);
      const { error: expErr } = await supabase.from('trip_expenses').insert({
        trip_id: dayRecord.trip_id,
        activity_id: activity.id,
        title: `Chi phí ${destName || 'tham quan'}`,
        amount: numericCost,
        category: expCat,
        paid_by: 'Tôi',
      });
      this.throwIfError(expErr);
    }

    if (activity) {
      if (activity.destinations) {
        (activity.destinations as any).category = finalCat;
      }
      (activity as any).cost = numericCost;
    }

    return activity;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 4b. CẬP NHẬT THÔNG TIN MỘT ĐỊA ĐIỂM TRONG LỊCH TRÌNH
  // ──────────────────────────────────────────────────────────────────────────
  async updateActivity(
    activityId: string,
    userId: string,
    dto: CreateTripActivityDto,
    userEmail?: string,
  ) {
    await this.assertCanEditActivity(activityId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    const { data: existingAct, error: fetchError } = await supabase
      .from('trip_activities')
      .select('id, destination_id, trip_day_id, trip_days(trip_id), destinations(id, is_custom, name, category)')
      .eq('id', activityId)
      .maybeSingle();

    this.throwIfError(fetchError);
    if (!existingAct) {
      throw new NotFoundException('Không tìm thấy hoạt động cần chỉnh sửa.');
    }

    let finalDestId = existingAct.destination_id;
    const destInfo = dto.custom_destination;
    const existingDest: any = existingAct.destinations;
    const destName = destInfo?.name || existingDest?.name || '';
    const finalCat = inferCategory(
      destName,
      destInfo?.category || existingDest?.category,
    );

    if (destInfo) {
      if (existingDest?.id && existingDest?.is_custom) {
        const { error: updateDestErr } = await supabase
          .from('destinations')
          .update({
            name: destInfo.name,
            address: destInfo.address || null,
            latitude: destInfo.latitude,
            longitude: destInfo.longitude,
            category: finalCat,
          })
          .eq('id', existingDest.id);
        this.throwIfError(updateDestErr);
      } else {
        const { data: newCustomDest, error: insertDestErr } = await supabase
          .from('destinations')
          .insert({
            name: destInfo.name,
            address: destInfo.address || null,
            latitude: destInfo.latitude,
            longitude: destInfo.longitude,
            is_custom: true,
            category: finalCat,
          })
          .select('id')
          .single();
        this.throwIfError(insertDestErr);
        if (newCustomDest?.id) {
          finalDestId = newCustomDest.id;
        }
      }
    }

    const newCost = dto.cost !== undefined && dto.cost !== null ? Number(dto.cost) : 0;

    const { data: updatedAct, error: updateActErr } = await supabase
      .from('trip_activities')
      .update({
        destination_id: finalDestId,
        start_time: dto.start_time !== undefined ? dto.start_time : null,
        note: dto.note !== undefined ? dto.note : null,
        category: finalCat,
        cost: newCost > 0 ? newCost : null,
      })
      .eq('id', activityId)
      .select(`*, destinations (*)`)
      .single();

    this.throwIfError(updateActErr);

    // Đồng bộ chi phí với bảng trip_expenses
    const tripId = (existingAct.trip_days as any)?.trip_id;
    if (tripId) {
      if (newCost > 0) {
        const expCat = mapCategoryToExpenseType(finalCat);
        const { data: existingExp } = await supabase
          .from('trip_expenses')
          .select('id')
          .eq('trip_id', tripId)
          .eq('activity_id', activityId)
          .maybeSingle();

        if (existingExp?.id) {
          await supabase
            .from('trip_expenses')
            .update({
              title: `Chi phí ${destName || 'tham quan'}`,
              amount: newCost,
              category: expCat,
            })
            .eq('id', existingExp.id);
        } else {
          await supabase.from('trip_expenses').insert({
            trip_id: tripId,
            activity_id: activityId,
            title: `Chi phí ${destName || 'tham quan'}`,
            amount: newCost,
            category: expCat,
            paid_by: 'Tôi',
          });
        }
      } else {
        await supabase
          .from('trip_expenses')
          .delete()
          .eq('trip_id', tripId)
          .eq('activity_id', activityId);
      }
    }

    if (updatedAct) {
      if (updatedAct.destinations) {
        (updatedAct.destinations as any).category = finalCat;
      }
      (updatedAct as any).cost = newCost > 0 ? newCost : null;
    }

    return updatedAct;
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 5. CẬP NHẬT THỨ TỰ HOẠT ĐỘNG
  // ──────────────────────────────────────────────────────────────────────────
  async reorderActivities(
    dayId: string,
    userId: string,
    dto: ReorderTripActivitiesDto,
    userEmail?: string,
  ) {
    await this.assertCanEditDay(dayId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    const updatePromises = dto.activities.map((item) => {
      const activityId = item.id || item.itemId;
      if (!activityId) return Promise.resolve({ error: null });

      return supabase
        .from('trip_activities')
        .update({ order_index: item.order_index })
        .eq('id', activityId)
        .eq('trip_day_id', dayId);
    });

    const results = await Promise.all(updatePromises);
    const anyError = results.find((r: any) => r.error);
    if (anyError?.error) {
      throw new HttpException(
        anyError.error.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const { data: updatedList, error: listError } = await supabase
      .from('trip_activities')
      .select(`*, destinations (*)`)
      .eq('trip_day_id', dayId)
      .order('order_index', { ascending: true });

    this.throwIfError(listError);

    return {
      message: 'Cập nhật thứ tự hoạt động thành công!',
      activities: updatedList || [],
    };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 6. XÓA MỘT ĐỊA ĐIỂM KHỎI LỊCH TRÌNH
  // ──────────────────────────────────────────────────────────────────────────
  async deleteActivity(activityId: string, userId: string, userEmail?: string) {
    await this.assertCanEditActivity(activityId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    // ON DELETE CASCADE tự động xóa trip_journals & trip_expenses liên quan
    const { error: delError } = await supabase
      .from('trip_activities')
      .delete()
      .eq('id', activityId);

    this.throwIfError(delError);

    return {
      message: 'Đã xóa địa điểm khỏi lịch trình thành công.',
      id: activityId,
    };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 7. TÌM KIẾM ĐỊA ĐIỂM (GET /destinations?search=...)
  // ──────────────────────────────────────────────────────────────────────────
  async searchDestinations(query?: string) {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('destinations')
      .select('id, name, address, latitude, longitude, is_custom, category')
      .order('name', { ascending: true })
      .limit(100);

    this.throwIfError(error);
    const list = data || [];

    if (!query || !query.trim()) {
      return list.slice(0, 30);
    }

    const q = query.trim().toLowerCase();
    const qNorm = removeVietnameseTones(query);

    return list
      .filter((item) => {
        const name = (item.name || '').toLowerCase();
        const addr = (item.address || '').toLowerCase();
        const nameNorm = removeVietnameseTones(item.name || '');
        const addrNorm = removeVietnameseTones(item.address || '');

        return (
          name.includes(q) ||
          addr.includes(q) ||
          nameNorm.includes(qNorm) ||
          addrNorm.includes(qNorm)
        );
      })
      .slice(0, 30);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 8. MỤC 1.4: SAO CHÉP LỊCH TRÌNH (CLONE PUBLIC PLAN)
  // ──────────────────────────────────────────────────────────────────────────
  async cloneTrip(sourceTripId: string, userId: string, newStartDateStr?: string) {
    const supabase = this.supabaseService.getClient();

    const { data: sourceTrip } = await supabase
      .from('trips')
      .select(
        `
        *,
        trip_days (
          id,
          day_number,
          date,
          trip_activities (
            id,
            start_time,
            order_index,
            note,
            destination_id,
            category,
            cost
          )
        )
      `,
      )
      .eq('id', sourceTripId)
      .maybeSingle();

    if (!sourceTrip) {
      throw new NotFoundException('Không tìm thấy chuyến đi nguồn để sao chép.');
    }

    const sortedDays = (sourceTrip.trip_days || []).sort(
      (a: any, b: any) => a.day_number - b.day_number,
    );
    const totalDays = Math.max(sortedDays.length, 1);
    const msPerDay = 1000 * 60 * 60 * 24;

    let finalStartDate = sourceTrip.start_date;
    let finalEndDate = sourceTrip.end_date;
    const baseStart = newStartDateStr
      ? new Date(newStartDateStr + 'T00:00:00Z')
      : new Date();

    if (!isNaN(baseStart.getTime())) {
      const sY = baseStart.getUTCFullYear();
      const sM = String(baseStart.getUTCMonth() + 1).padStart(2, '0');
      const sD = String(baseStart.getUTCDate()).padStart(2, '0');
      finalStartDate = `${sY}-${sM}-${sD}`;

      const endObj = new Date(baseStart.getTime() + (totalDays - 1) * msPerDay);
      const eY = endObj.getUTCFullYear();
      const eM = String(endObj.getUTCMonth() + 1).padStart(2, '0');
      const eD = String(endObj.getUTCDate()).padStart(2, '0');
      finalEndDate = `${eY}-${eM}-${eD}`;
    }

    const newTripTitle = `${sourceTrip.title} (Bản sao)`;
    const { data: clonedTrip, error: cloneError } = await supabase
      .from('trips')
      .insert({
        user_id: userId,
        title: newTripTitle,
        description: sourceTrip.description,
        start_date: finalStartDate,
        end_date: finalEndDate,
        estimated_budget: Number(sourceTrip.estimated_budget ?? 5000000),
        privacy: 'PRIVATE',
        travel_style: sourceTrip.travel_style || 'Nghỉ dưỡng',
        clone_count: 0,
      })
      .select('*')
      .single();

    this.throwIfError(cloneError);

    // Tăng bộ đếm clone_count của bản gốc
    await supabase
      .from('trips')
      .update({ clone_count: Number(sourceTrip.clone_count || 0) + 1 })
      .eq('id', sourceTripId);

    for (let idx = 0; idx < sortedDays.length; idx++) {
      const day = sortedDays[idx];
      let shiftedDate = day.date;
      if (!isNaN(baseStart.getTime())) {
        const dObj = new Date(baseStart.getTime() + idx * msPerDay);
        const y = dObj.getUTCFullYear();
        const m = String(dObj.getUTCMonth() + 1).padStart(2, '0');
        const d = String(dObj.getUTCDate()).padStart(2, '0');
        shiftedDate = `${y}-${m}-${d}`;
      }

      const { data: newDay, error: newDayErr } = await supabase
        .from('trip_days')
        .insert({
          trip_id: clonedTrip.id,
          day_number: day.day_number,
          date: shiftedDate,
        })
        .select('*')
        .single();

      if (!newDayErr && newDay && day.trip_activities?.length > 0) {
        const actPayloads = day.trip_activities.map((act: any) => ({
          trip_day_id: newDay.id,
          destination_id: act.destination_id,
          start_time: act.start_time,
          order_index: act.order_index,
          note: act.note,
          category: act.category || null,
          cost: act.cost !== null && act.cost !== undefined ? Number(act.cost) : null,
        }));

        await supabase.from('trip_activities').insert(actPayloads);
      }
    }

    return this.getTripById(clonedTrip.id, userId);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 8b. MỤC 1.3: GHIM CỐ ĐỊNH ĐỊA ĐIỂM KHI TỐI ƯU ĐƯỜNG ĐI
  // ──────────────────────────────────────────────────────────────────────────
  async togglePinActivity(activityId: string) {
    const supabase = this.supabaseService.getClient();
    const { data: act, error: fetchErr } = await supabase
      .from('trip_activities')
      .select('is_pinned')
      .eq('id', activityId)
      .maybeSingle();

    this.throwIfError(fetchErr);
    const nextPinned = !act?.is_pinned;

    const { error: updErr } = await supabase
      .from('trip_activities')
      .update({ is_pinned: nextPinned })
      .eq('id', activityId);

    this.throwIfError(updErr);
    return {
      id: activityId,
      is_pinned: nextPinned,
    };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 9. MỤC 2.1: CHECK-IN THỜI GIAN THỰC & XÁC THỰC GPS (<= 500m)
  // ──────────────────────────────────────────────────────────────────────────
  async checkInActivity(
    activityId: string,
    isVerified?: boolean,
    userId?: string,
    userEmail?: string,
  ) {
    if (userId) await this.assertCanEditActivity(activityId, userId, userEmail);
    const supabase = this.supabaseService.getClient();
    const timestamp = new Date().toISOString();
    const verified = isVerified !== undefined ? !!isVerified : true;

    const { error } = await supabase
      .from('trip_activities')
      .update({
        checked_in_at: timestamp,
        is_verified_checkin: verified,
      })
      .eq('id', activityId);

    this.throwIfError(error);

    return {
      id: activityId,
      is_completed: true,
      is_verified_checkin: verified,
      checked_in_at: timestamp,
    };
  }

  async cancelCheckInActivity(activityId: string, userId?: string, userEmail?: string) {
    if (userId) await this.assertCanEditActivity(activityId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    const { error } = await supabase
      .from('trip_activities')
      .update({
        checked_in_at: null,
        is_verified_checkin: false,
      })
      .eq('id', activityId);

    this.throwIfError(error);

    return {
      id: activityId,
      is_completed: false,
      is_verified_checkin: false,
      checked_in_at: null,
    };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 10. MỤC 2.2: VIẾT NHẬT KÝ TRẢI NGHIỆM (+ TÙY CHỌN ĐĂNG REVIEW CÔNG KHAI)
  // ──────────────────────────────────────────────────────────────────────────
  async addActivityJournal(
    activityId: string,
    dto: CreateJournalDto,
    userId?: string,
    userName?: string,
    userEmail?: string,
  ) {
    if (userId) await this.assertCanEditActivity(activityId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    const { data: newJournal, error } = await supabase
      .from('trip_journals')
      .insert({
        activity_id: activityId,
        user_id: userId || null,
        content: dto.content,
        media_urls: dto.mediaUrls || [],
      })
      .select('id, activity_id, content, media_urls, created_at')
      .single();

    this.throwIfError(error);

    // Mục 2.2: Nếu bật "Đồng thời đăng làm Đánh giá công khai cho địa điểm này"
    if (dto.publishAsReview && dto.placeName) {
      await supabase.from('place_reviews').insert({
        place_name: dto.placeName,
        category: formatCategoryTitleCase(dto.category || inferCategory(dto.placeName)),
        user_id: userId || 'user',
        user_name: userName || 'Du khách',
        rating: dto.rating && dto.rating >= 1 && dto.rating <= 5 ? dto.rating : 5,
        comment: dto.content,
        media_urls: dto.mediaUrls || [],
        tags: dto.tags && dto.tags.length > 0 ? dto.tags : ['View đẹp'],
      });
    }

    return newJournal;
  }

  async getActivityJournals(activityId: string) {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('trip_journals')
      .select('id, activity_id, content, media_urls, created_at')
      .eq('activity_id', activityId)
      .order('created_at', { ascending: false });

    this.throwIfError(error);
    return data || [];
  }

  async deleteJournal(journalId: string, userId?: string, userEmail?: string) {
    const supabase = this.supabaseService.getClient();
    const { data: target } = await supabase
      .from('trip_journals')
      .select('id, activity_id')
      .eq('id', journalId)
      .maybeSingle();

    if (target && userId) {
      await this.assertCanEditActivity(target.activity_id, userId, userEmail);
    }

    const { error } = await supabase
      .from('trip_journals')
      .delete()
      .eq('id', journalId);

    this.throwIfError(error);
    return { id: journalId, message: 'Đã xóa nhật ký thành công.' };
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 11. MỤC 2.4: QUẢN LÝ VÀ GHI NHẬN CHI PHÍ THỰC TẾ PHÁT SINH (+ PAID_BY)
  // ──────────────────────────────────────────────────────────────────────────
  async getTripBudgetSummary(tripId: string) {
    const supabase = this.supabaseService.getClient();

    const [tripRes, expensesRes] = await Promise.all([
      supabase
        .from('trips')
        .select(
          `
          estimated_budget,
          trip_days (
            trip_activities (
              id,
              destinations (
                name
              )
            )
          )
        `,
        )
        .eq('id', tripId)
        .maybeSingle(),
      supabase
        .from('trip_expenses')
        .select('*')
        .eq('trip_id', tripId)
        .order('created_at', { ascending: false }),
    ]);

    this.throwIfError(tripRes.error);
    this.throwIfError(expensesRes.error);

    const tripData: any = tripRes.data;
    const estimatedBudget = Number(tripData?.estimated_budget ?? 5000000);

    const activityNameMap: Record<string, string> = {};
    if (tripData?.trip_days) {
      tripData.trip_days.forEach((d: any) => {
        (d.trip_activities || []).forEach((a: any) => {
          if (a.destinations?.name) {
            activityNameMap[a.id] = a.destinations.name;
          }
        });
      });
    }

    const expenses = (expensesRes.data || []).map((e: any) => ({
      ...e,
      amount: Number(e.amount || 0),
      activity_name: e.activity_id ? activityNameMap[e.activity_id] || undefined : undefined,
    }));

    const totalSpent = expenses.reduce((sum: number, e: any) => sum + Number(e.amount || 0), 0);
    const remaining = estimatedBudget - totalSpent;
    const percentageUsed =
      estimatedBudget > 0 ? Math.round((totalSpent / estimatedBudget) * 100) : 0;

    const byCategory: Record<string, number> = {
      FOOD: 0,
      TRANSPORT: 0,
      TICKET: 0,
      ACCOMMODATION: 0,
      OTHER: 0,
    };

    expenses.forEach((e: any) => {
      const cat = e.category || 'OTHER';
      byCategory[cat] = (byCategory[cat] || 0) + Number(e.amount || 0);
    });

    return {
      trip_id: tripId,
      estimated_budget: estimatedBudget,
      total_spent: totalSpent,
      remaining,
      percentage_used: percentageUsed,
      is_over_budget: totalSpent > estimatedBudget,
      by_category: byCategory,
      expenses,
    };
  }

  async updateTripBudget(
    tripId: string,
    dto: UpdateBudgetDto,
    userId?: string,
    userEmail?: string,
  ) {
    if (userId) await this.assertCanEditTrip(tripId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    const { error } = await supabase
      .from('trips')
      .update({ estimated_budget: Number(dto.estimated_budget) })
      .eq('id', tripId);

    this.throwIfError(error);
    return this.getTripBudgetSummary(tripId);
  }

  async addTripExpense(
    tripId: string,
    dto: CreateExpenseDto,
    userId?: string,
    userEmail?: string,
  ) {
    if (userId) await this.assertCanEditTrip(tripId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    const { error } = await supabase.from('trip_expenses').insert({
      trip_id: tripId,
      activity_id: dto.trip_item_id || null,
      title: dto.title,
      amount: Number(dto.amount),
      category: dto.category,
      paid_by: dto.paid_by || 'Tôi',
    });

    this.throwIfError(error);
    return this.getTripBudgetSummary(tripId);
  }

  async deleteTripExpense(
    tripId: string,
    expenseId: string,
    userId?: string,
    userEmail?: string,
  ) {
    if (userId) await this.assertCanEditTrip(tripId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    const { error } = await supabase
      .from('trip_expenses')
      .delete()
      .eq('id', expenseId)
      .eq('trip_id', tripId);

    this.throwIfError(error);
    return this.getTripBudgetSummary(tripId);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 12. MỤC 1.2: LẬP LỊCH TRÌNH NHÓM (COLLABORATION)
  // ──────────────────────────────────────────────────────────────────────────
  async getTripMembers(tripId: string) {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('trip_members')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true });

    this.throwIfError(error);
    return data || [];
  }

  async inviteTripMember(
    tripId: string,
    dto: InviteMemberDto,
    userId?: string,
    userEmail?: string,
  ) {
    if (userId) await this.assertCanEditTrip(tripId, userId, userEmail);
    const supabase = this.supabaseService.getClient();
    const normalizedEmail = dto.email.toLowerCase().trim();
    const role = dto.role || TripMemberRole.EDITOR;

    const { data: existing } = await supabase
      .from('trip_members')
      .select('id')
      .eq('trip_id', tripId)
      .ilike('email', normalizedEmail)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await supabase
        .from('trip_members')
        .update({ role })
        .eq('id', existing.id);
      this.throwIfError(error);
    } else {
      const { error } = await supabase.from('trip_members').insert({
        trip_id: tripId,
        email: normalizedEmail,
        role,
        status: 'ACCEPTED',
      });
      this.throwIfError(error);
    }

    return this.getTripMembers(tripId);
  }

  async removeTripMember(
    tripId: string,
    memberId: string,
    userId?: string,
    userEmail?: string,
  ) {
    if (userId) await this.assertCanEditTrip(tripId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    const { error } = await supabase
      .from('trip_members')
      .delete()
      .eq('id', memberId)
      .eq('trip_id', tripId);

    this.throwIfError(error);
    return this.getTripMembers(tripId);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 13. LẤY ACTIVE TRIP
  // ──────────────────────────────────────────────────────────────────────────
  async getActiveTrip(userId: string) {
    const supabase = this.supabaseService.getClient();

    const { data: trip, error } = await supabase
      .from('trips')
      .select('id')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    this.throwIfError(error);

    if (!trip) {
      throw new NotFoundException('Không tìm thấy chuyến đi đang diễn ra.');
    }

    return this.getTripById(trip.id, userId);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 14. [MỤC 3]: ĐÁNH GIÁ & REVIEW ĐỊA ĐIỂM (PLACE REVIEWS, TIPS & TAGS)
  // ──────────────────────────────────────────────────────────────────────────
  async getPlaceReviews(query?: { placeName?: string; category?: string; tag?: string }) {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('place_reviews')
      .select('*')
      .order('created_at', { ascending: false });

    this.throwIfError(error);
    let list: any[] = data || [];

    if (query?.placeName && query.placeName.trim()) {
      const q = removeVietnameseTones(query.placeName);
      list = list.filter((r) => removeVietnameseTones(r.place_name || '').includes(q));
    }
    if (query?.category && query.category.trim() && query.category !== 'ALL') {
      const catNorm = removeVietnameseTones(query.category);
      list = list.filter((r) => removeVietnameseTones(r.category || '') === catNorm);
    }

    // Thống kê số lượng từng Tag trên tập kết quả
    const tagStats: Record<string, number> = {};
    list.forEach((r) => {
      (r.tags || []).forEach((t: string) => {
        tagStats[t] = (tagStats[t] || 0) + 1;
      });
    });

    if (query?.tag && query.tag.trim()) {
      list = list.filter((r) => (r.tags || []).includes(query.tag!));
    }

    const reviewCount = list.length;
    const averageRating =
      reviewCount > 0
        ? Math.round((list.reduce((s, r) => s + Number(r.rating || 5), 0) / reviewCount) * 10) / 10
        : 0;

    return {
      average_rating: averageRating,
      review_count: reviewCount,
      tag_stats: tagStats,
      reviews: list,
    };
  }

  async addPlaceReview(
    userId: string,
    userName: string,
    payload: {
      place_name: string;
      category?: string;
      rating: number;
      comment: string;
      media_urls?: string[];
      tips?: { best_time?: string; ticket_price?: string; tips_note?: string };
      tags?: string[];
    },
  ) {
    if (!payload.place_name?.trim() || !payload.comment?.trim()) {
      throw new BadRequestException('Vui lòng nhập tên địa điểm và nội dung nhận xét.');
    }

    const supabase = this.supabaseService.getClient();
    const { error } = await supabase.from('place_reviews').insert({
      place_name: payload.place_name.trim(),
      category: formatCategoryTitleCase(payload.category || inferCategory(payload.place_name)),
      user_id: userId,
      user_name: userName || 'Du khách',
      rating: Math.min(5, Math.max(1, Number(payload.rating || 5))),
      comment: payload.comment.trim(),
      media_urls: payload.media_urls || [],
      tips: payload.tips || null,
      tags: payload.tags || [],
    });

    this.throwIfError(error);
    return this.getPlaceReviews();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 15. [MỤC 4]: TÌM KIẾM & KHÁM PHÁ LỊCH TRÌNH CÔNG KHAI, NEARBY & BOOKMARK
  // ──────────────────────────────────────────────────────────────────────────
  async discoverPublicTrips(
    userId: string,
    filters?: {
      search?: string;
      budgetRange?: string;
      durationRange?: string;
      travelStyle?: string;
      lat?: number;
      lng?: number;
    },
  ) {
    const supabase = this.supabaseService.getClient();

    const [tripsRes, reviewsRes] = await Promise.all([
      supabase
        .from('trips')
        .select(
          `
          *,
          trip_days (
            id,
            day_number,
            date,
            trip_activities (
              id,
              destinations (
                name,
                address,
                latitude,
                longitude
              )
            )
          ),
          trip_likes (
            user_id
          ),
          trip_comments (
            id
          ),
          trip_bookmarks (
            user_id
          )
        `,
        )
        .eq('privacy', 'PUBLIC')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase.from('place_reviews').select('place_name, rating'),
    ]);

    this.throwIfError(tripsRes.error);
    const allTrips = tripsRes.data || [];
    const allReviews = reviewsRes.data || [];

    const enriched = allTrips.map((t: any) => {
      const budget = Number(t.estimated_budget ?? 5000000);
      const style = t.travel_style || 'Nghỉ dưỡng';
      const dayCount = (t.trip_days || []).length || 1;
      const likes: string[] = (t.trip_likes || []).map((l: any) => l.user_id);
      const commentsCount = (t.trip_comments || []).length;
      const cloneCount = Number(t.clone_count || 0);
      const isBookmarked = (t.trip_bookmarks || []).some((b: any) => b.user_id === userId);
      const { trip_likes: _l, trip_comments: _c, trip_bookmarks: _b, ...rest } = t;

      return {
        ...rest,
        privacy: t.privacy || 'PUBLIC',
        estimated_budget: budget,
        travel_style: style,
        author_name: t.author_name || 'Cộng đồng Du lịch',
        day_count: dayCount,
        likes_count: likes.length,
        is_liked: likes.includes(userId),
        comments_count: commentsCount,
        clone_count: cloneCount,
        interaction_score: likes.length * 2 + commentsCount * 3 + cloneCount * 4,
        is_bookmarked: isBookmarked,
      };
    });

    let filtered = [...enriched];

    // 4.1: Tìm kiếm theo từ khóa
    if (filters?.search && filters.search.trim()) {
      const q = removeVietnameseTones(filters.search);
      filtered = filtered.filter((t: any) => {
        const titleMatch = removeVietnameseTones(t.title || '').includes(q);
        const descMatch = removeVietnameseTones(t.description || '').includes(q);
        const destMatch = (t.trip_days || []).some((d: any) =>
          (d.trip_activities || []).some((a: any) =>
            removeVietnameseTones(a.destinations?.name || '').includes(q),
          ),
        );
        return titleMatch || descMatch || destMatch;
      });
    }

    // 4.2: Bộ lọc nâng cao đa tiêu chí (AND condition)
    if (filters?.budgetRange && filters.budgetRange !== 'ALL') {
      if (filters.budgetRange === 'LOW') {
        filtered = filtered.filter((t: any) => t.estimated_budget <= 3000000);
      } else if (filters.budgetRange === 'MID') {
        filtered = filtered.filter(
          (t: any) => t.estimated_budget > 3000000 && t.estimated_budget <= 7000000,
        );
      } else if (filters.budgetRange === 'HIGH') {
        filtered = filtered.filter((t: any) => t.estimated_budget > 7000000);
      }
    }

    if (filters?.durationRange && filters.durationRange !== 'ALL') {
      if (filters.durationRange === 'SHORT') {
        filtered = filtered.filter((t: any) => t.day_count >= 1 && t.day_count <= 3);
      } else if (filters.durationRange === 'MEDIUM') {
        filtered = filtered.filter((t: any) => t.day_count >= 4 && t.day_count <= 7);
      } else if (filters.durationRange === 'LONG') {
        filtered = filtered.filter((t: any) => t.day_count > 7);
      }
    }

    if (filters?.travelStyle && filters.travelStyle !== 'ALL') {
      const sNorm = removeVietnameseTones(filters.travelStyle);
      filtered = filtered.filter(
        (t: any) => removeVietnameseTones(t.travel_style) === sNorm,
      );
    }

    // 4.3: Lịch trình nổi bật
    const featuredTrips = [...enriched].sort(
      (a: any, b: any) => b.interaction_score - a.interaction_score,
    );

    // 4.3: Địa điểm hot xung quanh (Rating >= 4.0)
    const hotPlaces = [
      { name: 'Bà Nà Hills - Cầu Vàng', category: 'Tham quan', lat: 15.9958, lng: 107.9965, address: 'Hòa Ninh, Hòa Vang, Đà Nẵng' },
      { name: 'Phố Cổ Hội An', category: 'Tham quan', lat: 15.8801, lng: 108.338, address: 'Phường Minh An, Hội An, Quảng Nam' },
      { name: 'Cầu Rồng & Cá Chép Hóa Rồng', category: 'Giải trí', lat: 16.0612, lng: 108.2272, address: 'Nguyễn Văn Linh, Hải Châu, Đà Nẵng' },
      { name: 'Mì Quảng Bếp Trang', category: 'Ẩm thực', lat: 16.0625, lng: 108.2141, address: '441 Ông Ích Khiêm, Hải Châu, Đà Nẵng' },
      { name: 'Bán đảo Sơn Trà & Chùa Linh Ứng', category: 'Tham quan', lat: 16.1009, lng: 108.2778, address: 'Hoàng Sa, Thọ Quang, Sơn Trà, Đà Nẵng' },
    ]
      .map((p) => {
        const placeRevs = allReviews.filter(
          (r: any) => removeVietnameseTones(r.place_name || '') === removeVietnameseTones(p.name),
        );
        const avgRating =
          placeRevs.length > 0
            ? Math.round(
                (placeRevs.reduce((s: number, r: any) => s + Number(r.rating || 5), 0) / placeRevs.length) * 10,
              ) / 10
            : 4.8;

        let distanceKm = 2.5;
        if (filters?.lat && filters?.lng) {
          const R = 6371;
          const dLat = ((p.lat - filters.lat) * Math.PI) / 180;
          const dLng = ((p.lng - filters.lng) * Math.PI) / 180;
          const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos((filters.lat * Math.PI) / 180) *
              Math.cos((p.lat * Math.PI) / 180) *
              Math.sin(dLng / 2) ** 2;
          distanceKm = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
        }

        return {
          ...p,
          average_rating: avgRating,
          review_count: placeRevs.length || 1,
          distance_km: distanceKm,
        };
      })
      .filter((p) => p.average_rating >= 4.0)
      .sort((a, b) => a.distance_km - b.distance_km);

    return {
      trips: filtered,
      featured_trips: featuredTrips.slice(0, 5),
      nearby_places: hotPlaces,
    };
  }

  // 4.4: Lưu lịch trình vào bộ sưu tập cá nhân (Bookmark & Collections)
  async toggleBookmarkTrip(userId: string, tripId: string, collectionName?: string) {
    const supabase = this.supabaseService.getClient();
    const col = (collectionName || 'Lịch trình yêu thích').trim();

    const { data: existing } = await supabase
      .from('trip_bookmarks')
      .select('id')
      .eq('user_id', userId)
      .eq('trip_id', tripId)
      .maybeSingle();

    if (existing?.id && !collectionName) {
      const { error } = await supabase
        .from('trip_bookmarks')
        .delete()
        .eq('id', existing.id);
      this.throwIfError(error);
      return { is_bookmarked: false, collection_name: null };
    }

    if (existing?.id) {
      const { error } = await supabase
        .from('trip_bookmarks')
        .update({ collection_name: col })
        .eq('id', existing.id);
      this.throwIfError(error);
    } else {
      const { error } = await supabase.from('trip_bookmarks').insert({
        user_id: userId,
        trip_id: tripId,
        collection_name: col,
      });
      this.throwIfError(error);
    }

    return { is_bookmarked: true, collection_name: col };
  }

  async getUserBookmarks(userId: string) {
    const supabase = this.supabaseService.getClient();
    const { data: userBms, error } = await supabase
      .from('trip_bookmarks')
      .select(
        `
        id,
        user_id,
        trip_id,
        collection_name,
        created_at,
        trips (
          id,
          title,
          description,
          start_date,
          end_date,
          estimated_budget,
          trip_days (id)
        )
      `,
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    this.throwIfError(error);

    return (userBms || [])
      .filter((b: any) => b.trips)
      .map((b: any) => {
        const t = b.trips;
        return {
          id: b.id,
          user_id: b.user_id,
          trip_id: b.trip_id,
          collection_name: b.collection_name,
          created_at: b.created_at,
          trip: {
            id: t.id,
            title: t.title,
            description: t.description,
            start_date: t.start_date,
            end_date: t.end_date,
            day_count: (t.trip_days || []).length || 1,
            estimated_budget: Number(t.estimated_budget ?? 5000000),
          },
        };
      });
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 16. [MỤC 5]: TƯƠNG TÁC XÃ HỘI, QUYỀN RIÊNG TƯ, BÌNH LUẬN PHÂN CẤP & THÔNG BÁO
  // ──────────────────────────────────────────────────────────────────────────
  async updateTripMeta(
    tripId: string,
    payload: { privacy?: 'PRIVATE' | 'FRIENDS' | 'PUBLIC'; travel_style?: string },
    userId?: string,
    userEmail?: string,
  ) {
    if (userId) await this.assertCanEditTrip(tripId, userId, userEmail);
    const supabase = this.supabaseService.getClient();

    const updateData: Record<string, any> = {};
    if (payload.privacy) updateData.privacy = payload.privacy;
    if (payload.travel_style) updateData.travel_style = payload.travel_style;

    const { data, error } = await supabase
      .from('trips')
      .update(updateData)
      .eq('id', tripId)
      .select('privacy, travel_style, author_name, author_email, clone_count')
      .single();

    this.throwIfError(error);
    return data;
  }

  async toggleTripLike(tripId: string, userId: string, actorName?: string) {
    const supabase = this.supabaseService.getClient();

    const { data: existing } = await supabase
      .from('trip_likes')
      .select('trip_id')
      .eq('trip_id', tripId)
      .eq('user_id', userId)
      .maybeSingle();

    let isLiked = false;

    if (existing) {
      const { error } = await supabase
        .from('trip_likes')
        .delete()
        .eq('trip_id', tripId)
        .eq('user_id', userId);
      this.throwIfError(error);
    } else {
      const { error } = await supabase
        .from('trip_likes')
        .insert({ trip_id: tripId, user_id: userId });
      this.throwIfError(error);
      isLiked = true;

      // Tạo thông báo cho chủ lịch trình
      const { data: trip } = await supabase
        .from('trips')
        .select('user_id, title')
        .eq('id', tripId)
        .maybeSingle();

      if (trip && trip.user_id !== userId) {
        await supabase.from('notifications').insert({
          user_id: trip.user_id,
          actor_name: actorName || 'Một du khách',
          type: 'LIKE_TRIP',
          message: `${actorName || 'Một du khách'} đã thả tim lịch trình "${trip.title}" của bạn.`,
          trip_id: tripId,
          is_read: false,
        });
      }
    }

    const { count } = await supabase
      .from('trip_likes')
      .select('user_id', { count: 'exact', head: true })
      .eq('trip_id', tripId);

    return {
      trip_id: tripId,
      is_liked: isLiked,
      likes_count: count || 0,
    };
  }

  async getTripComments(tripId: string, userId: string) {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('trip_comments')
      .select('*')
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true });

    this.throwIfError(error);

    return (data || []).map((c: any) => {
      const likes: string[] = Array.isArray(c.likes) ? c.likes : [];
      return {
        ...c,
        likes,
        likes_count: likes.length,
        is_liked: likes.includes(userId),
      };
    });
  }

  async addTripComment(
    tripId: string,
    userId: string,
    userName: string,
    payload: { content: string; parent_comment_id?: string },
  ) {
    if (!payload.content?.trim()) {
      throw new BadRequestException('Nội dung bình luận không được để trống.');
    }

    const supabase = this.supabaseService.getClient();
    const { error } = await supabase.from('trip_comments').insert({
      trip_id: tripId,
      user_id: userId,
      user_name: userName || 'Du khách',
      content: payload.content.trim(),
      parent_comment_id: payload.parent_comment_id || null,
      likes: [],
    });

    this.throwIfError(error);

    // Thông báo cho chủ lịch trình
    const { data: trip } = await supabase
      .from('trips')
      .select('user_id, title')
      .eq('id', tripId)
      .maybeSingle();

    if (trip && trip.user_id !== userId) {
      await supabase.from('notifications').insert({
        user_id: trip.user_id,
        actor_name: userName || 'Du khách',
        type: payload.parent_comment_id ? 'REPLY' : 'COMMENT',
        message: `${userName || 'Du khách'} đã ${payload.parent_comment_id ? 'phản hồi bình luận' : 'bình luận'} trong lịch trình "${trip.title}".`,
        trip_id: tripId,
        is_read: false,
      });
    }

    return this.getTripComments(tripId, userId);
  }

  async toggleCommentLike(commentId: string, userId: string) {
    const supabase = this.supabaseService.getClient();
    const { data: cmt, error: findErr } = await supabase
      .from('trip_comments')
      .select('id, trip_id, likes')
      .eq('id', commentId)
      .maybeSingle();

    this.throwIfError(findErr);
    if (!cmt) throw new NotFoundException('Không tìm thấy bình luận.');

    const likes: string[] = Array.isArray(cmt.likes) ? [...cmt.likes] : [];
    const idx = likes.indexOf(userId);
    if (idx >= 0) {
      likes.splice(idx, 1);
    } else {
      likes.push(userId);
    }

    const { error: updErr } = await supabase
      .from('trip_comments')
      .update({ likes })
      .eq('id', commentId);

    this.throwIfError(updErr);
    return this.getTripComments(cmt.trip_id, userId);
  }

  // 5.2: Theo dõi (Follow) & Mutual Follow (Bạn bè hai chiều)
  async toggleFollowUser(
    followerId: string,
    followerName: string,
    targetUserId: string,
    targetUserName?: string,
  ) {
    const supabase = this.supabaseService.getClient();

    const { data: existing } = await supabase
      .from('user_follows')
      .select('follower_id')
      .eq('follower_id', followerId)
      .eq('following_id', targetUserId)
      .maybeSingle();

    let isFollowing = false;

    if (existing) {
      const { error } = await supabase
        .from('user_follows')
        .delete()
        .eq('follower_id', followerId)
        .eq('following_id', targetUserId);
      this.throwIfError(error);
    } else {
      const { error } = await supabase.from('user_follows').insert({
        follower_id: followerId,
        following_id: targetUserId,
        following_name: targetUserName || 'Du khách',
      });
      this.throwIfError(error);
      isFollowing = true;

      await supabase.from('notifications').insert({
        user_id: targetUserId,
        actor_name: followerName || 'Du khách',
        type: 'FOLLOW',
        message: `${followerName || 'Du khách'} đã bắt đầu theo dõi bạn.`,
        is_read: false,
      });
    }

    let isMutualFriend = false;
    if (isFollowing) {
      const { data: reverse } = await supabase
        .from('user_follows')
        .select('follower_id')
        .eq('follower_id', targetUserId)
        .eq('following_id', followerId)
        .maybeSingle();
      isMutualFriend = !!reverse;
    }

    return {
      target_user_id: targetUserId,
      is_following: isFollowing,
      is_mutual_friend: isMutualFriend,
    };
  }

  // 5.4: Thông báo (Notifications)
  async getNotifications(userId: string) {
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .or(`user_id.eq.${userId},user_id.eq.all`)
      .order('created_at', { ascending: false })
      .limit(50);

    this.throwIfError(error);
    const list = data || [];
    const unreadCount = list.filter((n: any) => !n.is_read).length;

    return {
      unread_count: unreadCount,
      notifications: list,
    };
  }

  async markNotificationRead(notifId: string, userId: string) {
    const supabase = this.supabaseService.getClient();
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notifId);

    return this.getNotifications(userId);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // 17. [MỤC 6]: THỐNG KÊ CHUYẾN ĐI, BẢN ĐỒ CHECK-IN HÀNH TRÌNH & KHO ẢNH
  // ──────────────────────────────────────────────────────────────────────────
  private detectProvinceFromText(name: string, address?: string): string {
    const combined = removeVietnameseTones(`${name} ${address || ''}`);
    if (combined.includes('da nang') || combined.includes('son tra') || combined.includes('ba na') || combined.includes('hai chau') || combined.includes('my khe') || combined.includes('ngu hanh son')) {
      return 'Đà Nẵng';
    }
    if (combined.includes('hoi an') || combined.includes('quang nam') || combined.includes('ha nha')) {
      return 'Quảng Nam';
    }
    if (combined.includes('da lat') || combined.includes('lam dong') || combined.includes('xuan huong') || combined.includes('lam vien')) {
      return 'Lâm Đồng (Đà Lạt)';
    }
    if (combined.includes('ho chi minh') || combined.includes('sai gon') || combined.includes('quan 1') || combined.includes('ben thanh')) {
      return 'TP. Hồ Chí Minh';
    }
    if (combined.includes('ha noi') || combined.includes('hoan kiem') || combined.includes('ho tay')) {
      return 'Hà Nội';
    }
    if (combined.includes('nha trang') || combined.includes('khanh hoa')) {
      return 'Khánh Hòa (Nha Trang)';
    }
    if (combined.includes('phu quoc') || combined.includes('kien giang')) {
      return 'Kiên Giang (Phú Quốc)';
    }
    if (combined.includes('hue') || combined.includes('thua thien')) {
      return 'Thừa Thiên Huế';
    }
    return 'Đà Nẵng';
  }

  async updateExtendedUserProfile(
    userId: string,
    payload: { bio?: string; coverUrl?: string; phone?: string },
  ) {
    const supabase = this.supabaseService.getClient();
    const updateData: Record<string, any> = {};
    if (payload.bio !== undefined) updateData.bio = payload.bio;
    if (payload.coverUrl !== undefined) updateData.cover_url = payload.coverUrl;
    if (payload.phone !== undefined) updateData.phone = payload.phone;

    const { data, error } = await supabase
      .from('users')
      .update(updateData)
      .eq('id', userId)
      .select('bio, cover_url, phone')
      .single();

    this.throwIfError(error);
    return data || {};
  }

  async getUserStats(userId: string) {
    const supabase = this.supabaseService.getClient();

    const [tripsRes, userRes, followersRes, followingRes, bookmarks] = await Promise.all([
      supabase
        .from('trips')
        .select(
          `
          id,
          title,
          start_date,
          end_date,
          privacy,
          travel_style,
          trip_days (
            id,
            trip_id,
            day_number,
            date,
            trip_activities (
              id,
              start_time,
              order_index,
              note,
              checked_in_at,
              destinations (
                id,
                name,
                address,
                latitude,
                longitude
              ),
              trip_journals (
                id,
                content,
                media_urls,
                created_at
              )
            )
          )
        `,
        )
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('users')
        .select('bio, cover_url, phone')
        .eq('id', userId)
        .maybeSingle(),
      supabase
        .from('user_follows')
        .select('follower_id', { count: 'exact', head: true })
        .eq('following_id', userId),
      supabase
        .from('user_follows')
        .select('following_id', { count: 'exact', head: true })
        .eq('follower_id', userId),
      this.getUserBookmarks(userId),
    ]);

    this.throwIfError(tripsRes.error);

    const userTrips = tripsRes.data || [];
    const totalTrips = userTrips.length;

    let totalDays = 0;
    let totalActivities = 0;
    let totalCheckIns = 0;
    const destinationsMap = new Map<string, string>();
    const provinceCheckInCounts: Record<string, number> = {};
    const gallery: Array<{
      id: string;
      url: string;
      activityName: string;
      tripTitle: string;
      date: string;
      content?: string;
    }> = [];

    userTrips.forEach((t: any) => {
      const days = t.trip_days || [];
      totalDays += days.length;
      days.forEach((d: any) => {
        const acts = d.trip_activities || [];
        totalActivities += acts.length;
        acts.forEach((a: any) => {
          const destName = a.destinations?.name || 'Điểm đến';
          const destAddr = a.destinations?.address || '';
          if (a.destinations?.id) {
            destinationsMap.set(a.destinations.id, destName);
          }

          if (a.checked_in_at) {
            totalCheckIns++;
            const prov = this.detectProvinceFromText(destName, destAddr);
            provinceCheckInCounts[prov] = (provinceCheckInCounts[prov] || 0) + 1;
          }

          (a.trip_journals || []).forEach((j: any) => {
            (j.media_urls || []).forEach((url: string, idx: number) => {
              gallery.push({
                id: `${j.id}-${idx}`,
                url,
                activityName: destName,
                tripTitle: t.title,
                date: d.date,
                content: j.content,
              });
            });
          });
        });
      });
    });

    const visitedProvinces = Object.entries(provinceCheckInCounts).map(
      ([province, count]) => ({
        province,
        checkInCount: count,
      }),
    );

    const profileExt: any = userRes.data || {};

    return {
      totalTrips,
      totalDays,
      totalActivities,
      totalDestinations: destinationsMap.size || totalActivities,
      totalCheckIns,
      totalProvinces: visitedProvinces.length,
      visitedProvinces,
      followersCount: followersRes.count || 0,
      followingCount: followingRes.count || 0,
      bio: profileExt.bio || '',
      coverUrl: profileExt.cover_url || '',
      phone: profileExt.phone || '',
      gallery,
      bookmarks,
      trips: userTrips.map((t: any) => ({
        id: t.id,
        title: t.title,
        startDate: t.start_date,
        endDate: t.end_date,
        dayCount: (t.trip_days || []).length,
        privacy: t.privacy || 'PUBLIC',
        travelStyle: t.travel_style || 'Nghỉ dưỡng',
      })),
    };
  }
}
