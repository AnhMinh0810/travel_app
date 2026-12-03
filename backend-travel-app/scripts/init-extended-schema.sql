-- ============================================================
-- SCRIPT SQL: MỞ RỘNG CSDL DU LỊCH TRỰC TIẾP TRÊN SUPABASE
-- Chuyển toàn bộ dữ liệu từ trips-extended.json sang PostgreSQL
-- Copy toàn bộ script này và chạy 1 lần trong Supabase SQL Editor
-- (An toàn với dữ liệu cũ: dùng IF NOT EXISTS, không xóa bảng cũ)
-- ============================================================

-- 1. Bổ sung cột mở rộng cho các bảng cốt lõi hiện có
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS cover_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS phone VARCHAR(30) DEFAULT '';

ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS estimated_budget NUMERIC(15, 2) NOT NULL DEFAULT 5000000,
  ADD COLUMN IF NOT EXISTS privacy VARCHAR(20) NOT NULL DEFAULT 'PUBLIC',
  ADD COLUMN IF NOT EXISTS travel_style VARCHAR(50) NOT NULL DEFAULT 'Nghỉ dưỡng',
  ADD COLUMN IF NOT EXISTS author_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS author_email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS clone_count INT NOT NULL DEFAULT 0;

ALTER TABLE public.destinations
  ADD COLUMN IF NOT EXISTS category VARCHAR(50);

ALTER TABLE public.trip_activities
  ADD COLUMN IF NOT EXISTS category VARCHAR(50),
  ADD COLUMN IF NOT EXISTS cost NUMERIC(15, 2),
  ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_verified_checkin BOOLEAN NOT NULL DEFAULT false;

-- 2. Bảng trip_journals (Nhật ký trải nghiệm & ảnh đính kèm theo hoạt động)
CREATE TABLE IF NOT EXISTS public.trip_journals (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id UUID NOT NULL REFERENCES public.trip_activities(id) ON DELETE CASCADE,
  user_id     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  content     TEXT NOT NULL DEFAULT '',
  media_urls  JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Bảng trip_expenses (Chi phí thực tế phát sinh của chuyến đi)
CREATE TABLE IF NOT EXISTS public.trip_expenses (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  activity_id UUID REFERENCES public.trip_activities(id) ON DELETE CASCADE,
  title       VARCHAR(255) NOT NULL,
  amount      NUMERIC(15, 2) NOT NULL DEFAULT 0,
  category    VARCHAR(50) NOT NULL DEFAULT 'OTHER',
  paid_by     VARCHAR(255) NOT NULL DEFAULT 'Tôi',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Bảng trip_members (Thành viên cộng tác nhóm: EDITOR / VIEWER)
CREATE TABLE IF NOT EXISTS public.trip_members (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  email       VARCHAR(255) NOT NULL,
  role        VARCHAR(20) NOT NULL DEFAULT 'EDITOR',
  status      VARCHAR(20) NOT NULL DEFAULT 'ACCEPTED',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_trip_member_email UNIQUE (trip_id, email)
);

-- 5. Bảng place_reviews (Đánh giá địa điểm cộng đồng kèm Tips & Tags)
CREATE TABLE IF NOT EXISTS public.place_reviews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_name  VARCHAR(255) NOT NULL,
  category    VARCHAR(50) NOT NULL DEFAULT 'Tham quan',
  user_id     VARCHAR(100) NOT NULL,
  user_name   VARCHAR(255) NOT NULL DEFAULT 'Du khách',
  rating      INT NOT NULL DEFAULT 5 CHECK (rating >= 1 AND rating <= 5),
  comment     TEXT NOT NULL,
  media_urls  JSONB NOT NULL DEFAULT '[]'::jsonb,
  tips        JSONB,
  tags        JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Bảng trip_bookmarks (Lưu lịch trình vào Bộ sưu tập cá nhân)
CREATE TABLE IF NOT EXISTS public.trip_bookmarks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  trip_id         UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  collection_name VARCHAR(255) NOT NULL DEFAULT 'Lịch trình yêu thích',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_trip_bookmark UNIQUE (user_id, trip_id)
);

-- 7. Bảng trip_likes (Lượt thả tim lịch trình công khai)
CREATE TABLE IF NOT EXISTS public.trip_likes (
  trip_id    UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (trip_id, user_id)
);

-- 8. Bảng trip_comments (Bình luận & phản hồi phân cấp trên lịch trình)
CREATE TABLE IF NOT EXISTS public.trip_comments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id           UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_name         VARCHAR(255) NOT NULL DEFAULT 'Du khách',
  content           TEXT NOT NULL,
  parent_comment_id UUID REFERENCES public.trip_comments(id) ON DELETE CASCADE,
  likes             JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Bảng user_follows (Theo dõi người dùng / Bạn bè hai chiều)
CREATE TABLE IF NOT EXISTS public.user_follows (
  follower_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  following_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  following_name  VARCHAR(255),
  following_email VARCHAR(255),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id)
);

-- 10. Bảng notifications (Thông báo tương tác xã hội)
CREATE TABLE IF NOT EXISTS public.notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     VARCHAR(100) NOT NULL,
  actor_name  VARCHAR(255) NOT NULL DEFAULT 'Du khách',
  type        VARCHAR(30) NOT NULL,
  message     TEXT NOT NULL,
  trip_id     UUID REFERENCES public.trips(id) ON DELETE CASCADE,
  is_read     BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Tạo Indexes để tối ưu truy vấn
CREATE INDEX IF NOT EXISTS idx_trip_journals_activity_id ON public.trip_journals(activity_id);
CREATE INDEX IF NOT EXISTS idx_trip_expenses_trip_id ON public.trip_expenses(trip_id);
CREATE INDEX IF NOT EXISTS idx_trip_expenses_activity_id ON public.trip_expenses(activity_id);
CREATE INDEX IF NOT EXISTS idx_trip_members_trip_id ON public.trip_members(trip_id);
CREATE INDEX IF NOT EXISTS idx_trip_members_email ON public.trip_members(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_place_reviews_created_at ON public.place_reviews(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trip_bookmarks_user_id ON public.trip_bookmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_trip_comments_trip_id ON public.trip_comments(trip_id);
CREATE INDEX IF NOT EXISTS idx_user_follows_follower_id ON public.user_follows(follower_id);
CREATE INDEX IF NOT EXISTS idx_user_follows_following_id ON public.user_follows(following_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id, created_at DESC);

-- 12. Phân quyền truy cập (Đồng bộ với init-trips-core-schema.sql)
ALTER TABLE public.trip_journals DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_expenses DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_members DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_reviews DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_bookmarks DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_likes DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_comments DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_follows DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications DISABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.trip_journals TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.trip_expenses TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.trip_members TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.place_reviews TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.trip_bookmarks TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.trip_likes TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.trip_comments TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.user_follows TO postgres, anon, authenticated, service_role;
GRANT ALL ON TABLE public.notifications TO postgres, anon, authenticated, service_role;

-- 13. Chèn 4 bài Review cộng đồng mẫu nếu bảng place_reviews đang trống
INSERT INTO public.place_reviews (place_name, category, user_id, user_name, rating, comment, media_urls, tips, tags, created_at)
SELECT * FROM (
  VALUES
    (
      'Bà Nà Hills - Cầu Vàng',
      'Tham quan',
      'community-1',
      'Minh Anh',
      5,
      'Không khí trên đỉnh Bà Nà mát lạnh cả ngày, Cầu Vàng buổi sáng sớm chụp ảnh cực kỳ lung linh và ít người!',
      '[]'::jsonb,
      '{"best_time":"07:30 - 10:00 sáng","ticket_price":"900.000 đ / người lớn","tips_note":"Nên mang theo áo khoác mỏng vì chiều tối sương xuống khá lạnh."}'::jsonb,
      '["View đẹp","Thân thiện gia đình","Có chỗ đậu xe"]'::jsonb,
      '2026-11-01T08:30:00.000Z'::timestamptz
    ),
    (
      'Phố Cổ Hội An',
      'Tham quan',
      'community-2',
      'Hoàng Nam',
      5,
      'Phố đèn lồng về đêm dọc sông Hoài đẹp mê hồn. Đừng quên thử Cao lầu và thả hoa đăng trên sông nhé.',
      '[]'::jsonb,
      '{"best_time":"17:30 - 21:30 tối","ticket_price":"Miễn phí dạo phố (120.000 đ vé tham quan công trình cổ)","tips_note":"Trang phục nhẹ nhàng, màu trắng hoặc vàng chụp với tường cổ rất hợp."}'::jsonb,
      '["Phù hợp đi đêm","View đẹp","Giá bình dân"]'::jsonb,
      '2026-11-03T19:00:00.000Z'::timestamptz
    ),
    (
      'Mì Quảng Bếp Trang',
      'Ẩm thực',
      'community-3',
      'Thu Hà',
      4,
      'Mì quảng ếch và mì quảng đặc biệt đậm đà, rau sống tươi sạch, không gian quán lịch sự và phục vụ nhanh.',
      '[]'::jsonb,
      '{"best_time":"11:00 - 13:00 trưa","ticket_price":"55.000 - 95.000 đ / tô","tips_note":"Quán đông giờ trưa, đi nhóm đông nên đến sớm 15 phút."}'::jsonb,
      '["Giá bình dân","Thân thiện gia đình","Có chỗ đậu xe"]'::jsonb,
      '2026-11-05T12:15:00.000Z'::timestamptz
    ),
    (
      'Cầu Rồng & Cá Chép Hóa Rồng',
      'Giải trí',
      'community-1',
      'Minh Anh',
      5,
      'Xem Cầu Rồng phun lửa và phun nước lúc 21:00 tối cuối tuần rất sôi động!',
      '[]'::jsonb,
      '{"best_time":"20:45 tối Thứ 6, Thứ 7, Chủ Nhật","ticket_price":"Miễn phí","tips_note":"Đứng ở đầu cầu phía đường Trần Hưng Đạo xem rất rõ nhưng nhớ mang áo mưa mỏng kẻo ướt khi phun nước."}'::jsonb,
      '["Phù hợp đi đêm","View đẹp","Giá bình dân"]'::jsonb,
      '2026-11-08T21:10:00.000Z'::timestamptz
    )
) AS seed_data(place_name, category, user_id, user_name, rating, comment, media_urls, tips, tags, created_at)
WHERE NOT EXISTS (SELECT 1 FROM public.place_reviews LIMIT 1);

-- 14. Làm mới schema cache của PostgREST
NOTIFY pgrst, 'reload schema';
