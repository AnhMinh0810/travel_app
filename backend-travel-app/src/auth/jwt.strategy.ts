import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { SupabaseService } from '../supabase/supabase.service';

/**
 * Payload được giải mã từ JWT của hệ thống tự cấp phát.
 */
export interface JwtPayload {
  sub: string;
  email: string;
  fullName: string;
  iat?: number;
  exp?: number;
}

/**
 * Thông tin user gắn vào request sau khi xác thực thành công.
 * Được dùng bởi JwtAuthGuard và controller.
 */
export interface RequestUser {
  sub: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  authProvider: string;
  accessToken: string;
}

/**
 * JwtStrategy xác thực Bearer Token do hệ thống tự cấp phát.
 * Giải mã bằng JWT_SECRET trong .env, sau đó truy vấn public.users để
 * lấy thông tin mới nhất và gắn vào request.user.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    private readonly supabaseService: SupabaseService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') ?? 'fallback-secret',
      passReqToCallback: true,
    });
  }

  async validate(req: { headers: { authorization?: string } }, payload: JwtPayload): Promise<RequestUser> {
    const supabase = this.supabaseService.getClient();

    // Truy vấn user từ bảng public.users theo sub (UUID trong token)
    const { data, error } = await supabase
      .from('users')
      .select('id, email, full_name, avatar_url, auth_provider')
      .eq('id', payload.sub)
      .maybeSingle();

    if (error || !data) {
      throw new UnauthorizedException(
        'Token không hợp lệ hoặc tài khoản đã bị xóa.',
      );
    }

    // Trích xuất token gốc từ header để pass vào request.user.accessToken
    const authHeader = req.headers.authorization ?? '';
    const accessToken = authHeader.replace('Bearer ', '');

    return {
      sub: data.id as string,
      email: data.email as string,
      fullName: data.full_name as string,
      avatarUrl: (data.avatar_url as string | null) ?? null,
      authProvider: data.auth_provider as string,
      accessToken,
    };
  }
}
