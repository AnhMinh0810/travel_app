import apiClient from './api';

export interface GalleryItem {
  id: string;
  url: string;
  activityName: string;
  tripTitle: string;
  date: string;
  content?: string;
}

export interface VisitedProvince {
  province: string;
  checkInCount: number;
}

export interface BookmarkItem {
  id: string;
  user_id: string;
  trip_id: string;
  collection_name: string;
  created_at: string;
  trip?: {
    id: string;
    title: string;
    description?: string;
    start_date: string;
    end_date: string;
    day_count: number;
    estimated_budget: number;
  };
}

export interface PlaceReview {
  id: string;
  place_name: string;
  category: string;
  user_id: string;
  user_name: string;
  rating: number;
  comment: string;
  media_urls: string[];
  tips?: {
    best_time?: string;
    ticket_price?: string;
    tips_note?: string;
  };
  tags: string[];
  created_at: string;
}

export interface PlaceReviewsResponse {
  average_rating: number;
  review_count: number;
  tag_stats: Record<string, number>;
  reviews: PlaceReview[];
}

export interface TripComment {
  id: string;
  trip_id: string;
  user_id: string;
  user_name: string;
  content: string;
  parent_comment_id?: string | null;
  likes: string[];
  likes_count: number;
  is_liked: boolean;
  created_at: string;
}

export interface AppNotification {
  id: string;
  user_id: string;
  actor_name: string;
  type: 'FOLLOW' | 'LIKE_TRIP' | 'COMMENT' | 'REPLY' | 'INVITE';
  message: string;
  trip_id?: string;
  is_read: boolean;
  created_at: string;
}

export interface UserStats {
  totalTrips: number;
  totalDays: number;
  totalActivities: number;
  totalDestinations: number;
  totalCheckIns: number;
  totalProvinces?: number;
  visitedProvinces?: VisitedProvince[];
  followersCount?: number;
  followingCount?: number;
  bio?: string;
  coverUrl?: string;
  phone?: string;
  bookmarks?: BookmarkItem[];
  gallery: GalleryItem[];
  trips: Array<{
    id: string;
    title: string;
    startDate: string;
    endDate: string;
    dayCount: number;
    privacy?: string;
    travelStyle?: string;
  }>;
}

export interface Destination {
  id: string;
  name: string;
  address?: string | null;
  latitude: number;
  longitude: number;
  is_custom: boolean;
  category?: string;
}

export interface TripJournal {
  id: string;
  activity_id: string;
  content: string;
  media_urls: string[];
  created_at: string;
}

export interface TripExpense {
  id: string;
  trip_id: string;
  activity_id?: string;
  activity_name?: string;
  title: string;
  amount: number;
  category: string;
  paid_by?: string;
  created_at: string;
}

export interface TripMember {
  id: string;
  trip_id: string;
  email: string;
  role: 'EDITOR' | 'VIEWER';
  status: string;
  created_at: string;
}

export interface BudgetSummary {
  trip_id: string;
  estimated_budget: number;
  total_spent: number;
  remaining: number;
  percentage_used: number;
  is_over_budget: boolean;
  by_category: Record<string, number>;
  expenses: TripExpense[];
}

export interface TripActivity {
  id: string;
  start_time?: string | null;
  order_index: number;
  note?: string | null;
  cost?: number | null;
  is_pinned?: boolean;
  is_verified_checkin?: boolean;
  destinations?: Destination | null;
  is_completed?: boolean;
  checked_in_at?: string | null;
  journals?: TripJournal[];
}

export interface TripDay {
  id: string;
  day_number: number;
  date: string;
  trip_activities?: TripActivity[];
}

export interface Trip {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  start_date: string;
  end_date: string;
  estimated_budget?: number;
  privacy?: 'PRIVATE' | 'FRIENDS' | 'PUBLIC';
  travel_style?: string;
  author_name?: string;
  day_count?: number;
  likes_count?: number;
  is_liked?: boolean;
  comments_count?: number;
  clone_count?: number;
  is_bookmarked?: boolean;
  my_role?: 'OWNER' | 'EDITOR' | 'VIEWER';
  created_at: string;
  updated_at: string;
  trip_days?: TripDay[];
  expenses?: TripExpense[];
  members?: TripMember[];
}

export interface CreateTripPayload {
  title: string;
  description?: string;
  start_date: string; // YYYY-MM-DD
  end_date: string;   // YYYY-MM-DD
  estimated_budget?: number;
  travel_style?: string;
  privacy?: 'PRIVATE' | 'FRIENDS' | 'PUBLIC';
}

export interface CustomDestinationPayload {
  name: string;
  address?: string;
  latitude: number;
  longitude: number;
  category?: string;
}

export interface AddActivityPayload {
  destination_id?: string;
  custom_destination?: CustomDestinationPayload;
  start_time?: string;   // HH:MM
  order_index?: number;
  note?: string;
  cost?: number;
}

export interface ReorderItem {
  id: string;
  order_index: number;
}

export interface ReorderPayload {
  activities: ReorderItem[];
}

export interface SearchDestination {
  id: string;
  name: string;
  address?: string | null;
  latitude: number;
  longitude: number;
  is_custom: boolean;
  category?: string;
}

export const tripsApi = {
  // ── 1. Quản lý chuyến đi cơ bản ──
  createTrip: async (payload: CreateTripPayload): Promise<Trip> => {
    const response = await apiClient.post<Trip>('/trips', payload);
    return response.data;
  },

  getTrips: async (): Promise<Trip[]> => {
    const response = await apiClient.get<Trip[]>('/trips');
    return response.data;
  },

  getTripById: async (id: string): Promise<Trip> => {
    const response = await apiClient.get<Trip>(`/trips/${id}`);
    return response.data;
  },

  deleteTrip: async (id: string): Promise<{ message: string; id: string }> => {
    const response = await apiClient.delete(`/trips/${id}`);
    return response.data;
  },

  addActivity: async (dayId: string, payload: AddActivityPayload): Promise<TripActivity> => {
    const response = await apiClient.post<TripActivity>(`/trips/days/${dayId}/activities`, payload);
    return response.data;
  },

  updateActivity: async (activityId: string, payload: AddActivityPayload): Promise<TripActivity> => {
    const response = await apiClient.patch<TripActivity>(`/trips/activities/${activityId}`, payload);
    return response.data;
  },

  reorderActivities: async (dayId: string, payload: ReorderPayload): Promise<{ message: string; activities: TripActivity[] }> => {
    const response = await apiClient.put(`/trips/days/${dayId}/reorder`, payload);
    return response.data;
  },

  deleteActivity: async (activityId: string): Promise<{ message: string; id: string }> => {
    const response = await apiClient.delete(`/trips/activities/${activityId}`);
    return response.data;
  },

  searchDestinations: async (query: string): Promise<SearchDestination[]> => {
    const response = await apiClient.get<SearchDestination[]>('/destinations', {
      params: { search: query },
    });
    return response.data;
  },

  // ── [MỤC 1.3]: Ghim cố định địa điểm khi tối ưu đường đi ──
  togglePinActivity: async (activityId: string): Promise<{ id: string; is_pinned: boolean }> => {
    const response = await apiClient.post(`/trips/activities/${activityId}/toggle-pin`);
    return response.data;
  },

  // ── [MỤC 1.4]: Sao chép lịch trình (Clone) kèm ngày khởi hành mới ──
  cloneTrip: async (tripId: string, startDate?: string): Promise<Trip> => {
    const response = await apiClient.post<Trip>(`/trips/${tripId}/clone`, {
      start_date: startDate,
    });
    return response.data;
  },

  // ── [MỤC 1.2]: Lập lịch trình nhóm (Real-time Collaboration) ──
  getMembers: async (tripId: string): Promise<TripMember[]> => {
    const response = await apiClient.get<TripMember[]>(`/trips/${tripId}/members`);
    return response.data;
  },

  inviteMember: async (tripId: string, payload: { email: string; role?: 'EDITOR' | 'VIEWER' }): Promise<TripMember[]> => {
    const response = await apiClient.post<TripMember[]>(`/trips/${tripId}/members`, payload);
    return response.data;
  },

  removeMember: async (tripId: string, memberId: string): Promise<TripMember[]> => {
    const response = await apiClient.delete<TripMember[]>(`/trips/${tripId}/members/${memberId}`);
    return response.data;
  },

  // ── [MỤC 2.1]: Check-in thời gian thực (+ xác thực GPS <= 500m) ──
  checkIn: async (
    activityId: string,
    isVerified?: boolean,
  ): Promise<{ id: string; is_completed: boolean; is_verified_checkin?: boolean; checked_in_at: string }> => {
    const response = await apiClient.post(`/trips/activities/${activityId}/check-in`, { isVerified });
    return response.data;
  },

  cancelCheckIn: async (activityId: string): Promise<{ id: string; is_completed: boolean; checked_in_at: null }> => {
    const response = await apiClient.post(`/trips/activities/${activityId}/cancel-check-in`);
    return response.data;
  },

  // ── [MỤC 2.2]: Viết nhật ký trải nghiệm đính kèm ảnh (+ tùy chọn đăng Review công khai) ──
  getJournals: async (activityId: string): Promise<TripJournal[]> => {
    const response = await apiClient.get<TripJournal[]>(`/trips/activities/${activityId}/journals`);
    return response.data;
  },

  addJournal: async (
    activityId: string,
    payload: {
      content: string;
      mediaUrls?: string[];
      publishAsReview?: boolean;
      rating?: number;
      placeName?: string;
      category?: string;
      tags?: string[];
    },
  ): Promise<TripJournal> => {
    const response = await apiClient.post<TripJournal>(`/trips/activities/${activityId}/journals`, payload);
    return response.data;
  },

  deleteJournal: async (journalId: string): Promise<{ id: string }> => {
    const response = await apiClient.delete(`/trips/journals/${journalId}`);
    return response.data;
  },

  // ── [MỤC 2.4]: Quản lý và ghi nhận chi phí thực tế (+ paid_by) ──
  getBudgetSummary: async (tripId: string): Promise<BudgetSummary> => {
    const response = await apiClient.get<BudgetSummary>(`/trips/${tripId}/budget`);
    return response.data;
  },

  updateBudget: async (tripId: string, estimated_budget: number): Promise<BudgetSummary> => {
    const response = await apiClient.put<BudgetSummary>(`/trips/${tripId}/budget`, { estimated_budget });
    return response.data;
  },

  addExpense: async (
    tripId: string,
    payload: { title: string; amount: number; category: string; trip_item_id?: string; paid_by?: string },
  ): Promise<BudgetSummary> => {
    const response = await apiClient.post<BudgetSummary>(`/trips/${tripId}/expenses`, payload);
    return response.data;
  },

  deleteExpense: async (tripId: string, expenseId: string): Promise<BudgetSummary> => {
    const response = await apiClient.delete<BudgetSummary>(`/trips/${tripId}/expenses/${expenseId}`);
    return response.data;
  },

  // ── [MỤC 3]: Đánh giá & Review địa điểm (Place Reviews, Tips & Tags) ──
  getPlaceReviews: async (params?: { placeName?: string; category?: string; tag?: string }): Promise<PlaceReviewsResponse> => {
    const response = await apiClient.get<PlaceReviewsResponse>('/trips/reviews/list', { params });
    return response.data;
  },

  addPlaceReview: async (payload: {
    place_name: string;
    category?: string;
    rating: number;
    comment: string;
    media_urls?: string[];
    tips?: { best_time?: string; ticket_price?: string; tips_note?: string };
    tags?: string[];
    user_name?: string;
  }): Promise<PlaceReviewsResponse> => {
    const response = await apiClient.post<PlaceReviewsResponse>('/trips/reviews/create', payload);
    return response.data;
  },

  // ── [MỤC 4]: Tìm kiếm & Khám phá lịch trình công khai, Nearby & Bookmark ──
  discoverPublicTrips: async (params?: {
    search?: string;
    budgetRange?: string;
    durationRange?: string;
    travelStyle?: string;
    lat?: number;
    lng?: number;
  }): Promise<{
    trips: Trip[];
    featured_trips: Trip[];
    nearby_places: Array<{
      name: string;
      category: string;
      lat: number;
      lng: number;
      address: string;
      average_rating: number;
      review_count: number;
      distance_km: number;
    }>;
  }> => {
    const response = await apiClient.get('/trips/discover/list', { params });
    return response.data;
  },

  toggleBookmarkTrip: async (
    tripId: string,
    collectionName?: string,
  ): Promise<{ is_bookmarked: boolean; collection_name: string | null }> => {
    const response = await apiClient.post(`/trips/${tripId}/bookmark`, {
      collection_name: collectionName,
    });
    return response.data;
  },

  getUserBookmarks: async (): Promise<BookmarkItem[]> => {
    const response = await apiClient.get<BookmarkItem[]>('/trips/bookmarks/list');
    return response.data;
  },

  // ── [MỤC 5]: Quyền riêng tư, Thả tim, Bình luận phân cấp, Follow & Thông báo ──
  updateTripMeta: async (
    tripId: string,
    payload: { privacy?: 'PRIVATE' | 'FRIENDS' | 'PUBLIC'; travel_style?: string },
  ): Promise<{ privacy: string; travel_style: string }> => {
    const response = await apiClient.put(`/trips/${tripId}/meta`, payload);
    return response.data;
  },

  toggleTripLike: async (
    tripId: string,
    actorName?: string,
  ): Promise<{ trip_id: string; is_liked: boolean; likes_count: number }> => {
    const response = await apiClient.post(`/trips/${tripId}/like`, { actor_name: actorName });
    return response.data;
  },

  getTripComments: async (tripId: string): Promise<TripComment[]> => {
    const response = await apiClient.get<TripComment[]>(`/trips/${tripId}/comments`);
    return response.data;
  },

  addTripComment: async (
    tripId: string,
    payload: { content: string; parent_comment_id?: string; user_name?: string },
  ): Promise<TripComment[]> => {
    const response = await apiClient.post<TripComment[]>(`/trips/${tripId}/comments`, payload);
    return response.data;
  },

  toggleCommentLike: async (commentId: string): Promise<TripComment[]> => {
    const response = await apiClient.post<TripComment[]>(`/trips/comments/${commentId}/like`);
    return response.data;
  },

  toggleFollowUser: async (payload: {
    target_user_id: string;
    target_user_name?: string;
    follower_name?: string;
  }): Promise<{ target_user_id: string; is_following: boolean; is_mutual_friend: boolean }> => {
    const response = await apiClient.post('/trips/social/follow', payload);
    return response.data;
  },

  getNotifications: async (): Promise<{ unread_count: number; notifications: AppNotification[] }> => {
    const response = await apiClient.get('/trips/notifications/list');
    return response.data;
  },

  markNotificationRead: async (
    notifId: string,
  ): Promise<{ unread_count: number; notifications: AppNotification[] }> => {
    const response = await apiClient.post(`/trips/notifications/${notifId}/read`);
    return response.data;
  },

  // ── [MỤC 6]: Thống kê chuyến đi, Bản đồ Check-in & Cập nhật Hồ sơ ──
  getUserStats: async (): Promise<UserStats> => {
    const response = await apiClient.get<UserStats>('/trips/user/stats');
    return response.data;
  },

  updateProfile: async (payload: { fullName?: string; avatarUrl?: string }): Promise<any> => {
    const response = await apiClient.patch('/auth/profile', payload);
    return response.data;
  },

  updateExtendedProfile: async (payload: {
    bio?: string;
    coverUrl?: string;
    phone?: string;
  }): Promise<{ bio?: string; cover_url?: string; phone?: string }> => {
    const response = await apiClient.patch('/trips/user/extended-profile', payload);
    return response.data;
  },
};
