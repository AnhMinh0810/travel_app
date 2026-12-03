-- ============================================================
-- INIT CUSTOM USERS TABLE
-- Chạy script này trên Supabase SQL Editor
-- Mục đích: Thay thế Supabase Auth bằng bảng public.users tự quản lý
-- ============================================================

-- ── BƯỚC 1: Tạo bảng public.users ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.users (
  id            UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  email         VARCHAR(255)  UNIQUE NOT NULL,
  password_hash TEXT          NULL,                    -- NULL nếu đăng nhập bằng Google
  full_name     VARCHAR(255)  NOT NULL,
  avatar_url    TEXT          NULL,
  google_id     VARCHAR(255)  UNIQUE NULL,             -- sub từ Google
  auth_provider VARCHAR(50)   NOT NULL DEFAULT 'local', -- 'local' hoặc 'google'
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- ── BƯỚC 2: Trigger tự cập nhật updated_at ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_set_updated_at ON public.users;
CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── BƯỚC 3: Row Level Security (tùy chọn) ────────────────────────────────────
-- Vì Backend sẽ dùng service_role key để truy vấn, không cần RLS nghiêm ngặt.
-- Nếu muốn bật, uncomment dòng dưới:
-- ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- ── BƯỚC 4: Cập nhật khóa ngoại từ trips/expenses/journals về public.users ───
-- (Chạy lần lượt nếu các bảng đã tồn tại với FK trỏ vào auth.users)

-- 4a. Bảng trips
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'trips'
      AND constraint_type = 'FOREIGN KEY'
      AND constraint_name LIKE '%user_id%'
  ) THEN
    ALTER TABLE public.trips DROP CONSTRAINT IF EXISTS trips_user_id_fkey;
    ALTER TABLE public.trips
      ADD CONSTRAINT trips_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
    RAISE NOTICE 'trips: Đã cập nhật FK -> public.users';
  ELSE
    RAISE NOTICE 'trips: Không có FK cũ cần cập nhật (hoặc bảng chưa tồn tại)';
  END IF;
END $$;

-- 4b. Bảng expenses
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'expenses'
      AND constraint_type = 'FOREIGN KEY'
      AND constraint_name LIKE '%user_id%'
  ) THEN
    ALTER TABLE public.expenses DROP CONSTRAINT IF EXISTS expenses_user_id_fkey;
    ALTER TABLE public.expenses
      ADD CONSTRAINT expenses_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
    RAISE NOTICE 'expenses: Đã cập nhật FK -> public.users';
  ELSE
    RAISE NOTICE 'expenses: Không có FK cũ cần cập nhật';
  END IF;
END $$;

-- 4c. Bảng journals
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'journals'
      AND constraint_type = 'FOREIGN KEY'
      AND constraint_name LIKE '%user_id%'
  ) THEN
    ALTER TABLE public.journals DROP CONSTRAINT IF EXISTS journals_user_id_fkey;
    ALTER TABLE public.journals
      ADD CONSTRAINT journals_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;
    RAISE NOTICE 'journals: Đã cập nhật FK -> public.users';
  ELSE
    RAISE NOTICE 'journals: Không có FK cũ cần cập nhật';
  END IF;
END $$;

-- ── BƯỚC 5: Kiểm tra kết quả ──────────────────────────────────────────────────
SELECT
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'users'
ORDER BY ordinal_position;
