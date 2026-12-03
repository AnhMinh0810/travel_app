import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { SupabaseService } from '../supabase/supabase.service';

/**
 * Thông tin user được gắn vào request.user sau khi xác thực JWT thành công.
 * Giữ nguyên tên SupabaseUser để không phải sửa imports ở TripsController.
 */
export interface SupabaseUser {
  sub: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  authProvider: string;
  accessToken: string;
}

/**
 * JwtAuthGuard xác thực JWT do hệ thống TỰ CẤP PHÁT (không còn dùng Supabase Auth).
 *
 * Luồng:
 *  1. Đọc Bearer token từ Authorization header.
 *  2. Giải mã bằng JWT_SECRET trong .env.
 *  3. Truy vấn bảng public.users để lấy thông tin user mới nhất.
 *  4. Gắn user vào request.user để controller dùng tiếp.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly supabaseService: SupabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();

    const authHeader = request.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException(
        'Authorization header bị thiếu hoặc không đúng định dạng Bearer.',
      );
    }

    const accessToken = authHeader.split(' ')[1];
    if (!accessToken) {
      throw new UnauthorizedException('Token không được để trống.');
    }

    // ── Giải mã JWT ──────────────────────────────────────────────
    let payload: { sub: string; email: string; fullName: string };
    try {
      payload = this.jwtService.verify(accessToken, {
        secret: this.configService.get<string>('JWT_SECRET'),
      }) as { sub: string; email: string; fullName: string };
    } catch {
      throw new UnauthorizedException(
        'Token không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
      );
    }

    // ── Truy vấn thông tin user mới nhất từ DB ───────────────────
    const supabase = this.supabaseService.getClient();
    const { data, error } = await supabase
      .from('users')
      .select('id, email, full_name, avatar_url, auth_provider')
      .eq('id', payload.sub)
      .maybeSingle();

    if (error || !data) {
      throw new UnauthorizedException(
        'Tài khoản không tồn tại hoặc đã bị xóa.',
      );
    }

    // ── Gắn user vào request ─────────────────────────────────────
    (request as Request & { user: SupabaseUser }).user = {
      sub: data.id as string,
      email: data.email as string,
      fullName: data.full_name as string,
      avatarUrl: (data.avatar_url as string | null) ?? null,
      authProvider: data.auth_provider as string,
      accessToken,
    };

    return true;
  }
}
