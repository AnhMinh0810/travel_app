-- ============================================================
-- MIGRATION: Quản lý & Lập kế hoạch lịch trình (Itineraries)
-- Chạy script này trên Supabase SQL Editor
-- ============================================================

-- 1. Bảng itineraries (Lịch trình tổng thể)
CREATE TABLE IF NOT EXISTS public.itineraries (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title            VARCHAR(255) NOT NULL,
  start_date       DATE NOT NULL,
  end_date         DATE NOT NULL,
  estimated_budget DECIMAL(12, 2) DEFAULT 0,
  privacy          VARCHAR(50) DEFAULT 'private' CHECK (privacy IN ('private', 'public', 'shared')),
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT check_dates CHECK (end_date >= start_date)
);

-- 2. Bảng day_plans (Các ngày chi tiết trong lịch trình)
CREATE TABLE IF NOT EXISTS public.day_plans (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_id UUID NOT NULL REFERENCES public.itineraries(id) ON DELETE CASCADE,
  day_number   INT NOT NULL,
  date         DATE NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  updated_at   TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_itinerary_day UNIQUE (itinerary_id, day_number)
);

-- 3. Bảng destinations (Danh mục địa điểm du lịch & tọa độ)
CREATE TABLE IF NOT EXISTS public.destinations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(255) NOT NULL,
  address       TEXT,
  latitude      DECIMAL(10, 7) NOT NULL,
  longitude     DECIMAL(10, 7) NOT NULL,
  category      VARCHAR(100) DEFAULT 'ATTRACTION',
  opening_hours JSONB DEFAULT '{}'::jsonb,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Bảng activities (Từng mốc hoạt động cụ thể trong từng ngày)
CREATE TABLE IF NOT EXISTS public.activities (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_plan_id    UUID NOT NULL REFERENCES public.day_plans(id) ON DELETE CASCADE,
  destination_id UUID REFERENCES public.destinations(id) ON DELETE SET NULL,
  start_time     TIME,
  end_time       TIME,
  order_index    INT NOT NULL DEFAULT 0,
  cost           DECIMAL(12, 2) DEFAULT 0,
  note           TEXT,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  updated_at     TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Tối ưu hóa truy vấn bằng Indexes
CREATE INDEX IF NOT EXISTS idx_itineraries_user_id ON public.itineraries(user_id);
CREATE INDEX IF NOT EXISTS idx_day_plans_itinerary_id ON public.day_plans(itinerary_id);
CREATE INDEX IF NOT EXISTS idx_activities_day_plan_id ON public.activities(day_plan_id);
CREATE INDEX IF NOT EXISTS idx_activities_destination_id ON public.activities(destination_id);

-- 6. Trigger tự động cập nhật updated_at
CREATE OR REPLACE FUNCTION public.set_itinerary_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_itineraries_updated_at ON public.itineraries;
CREATE TRIGGER trg_itineraries_updated_at
  BEFORE UPDATE ON public.itineraries
  FOR EACH ROW EXECUTE FUNCTION public.set_itinerary_updated_at();

DROP TRIGGER IF EXISTS trg_day_plans_updated_at ON public.day_plans;
CREATE TRIGGER trg_day_plans_updated_at
  BEFORE UPDATE ON public.day_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_itinerary_updated_at();

DROP TRIGGER IF EXISTS trg_activities_updated_at ON public.activities;
CREATE TRIGGER trg_activities_updated_at
  BEFORE UPDATE ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public.set_itinerary_updated_at();
