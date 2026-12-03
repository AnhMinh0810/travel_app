import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { resolve } from 'path';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SupabaseModule } from './supabase/supabase.module';
import { AuthModule } from './auth/auth.module';
import { TripsModule } from './trips/trips.module';
import { ItineraryModule } from './itinerary/itinerary.module';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // ConfigModule.forRoot với isGlobal: true giúp ConfigService inject được
    // ở mọi nơi mà không cần import lại ConfigModule
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        resolve(process.cwd(), '.env'),
        resolve(process.cwd(), 'backend-travel-app/.env'),
        resolve(__dirname, '../.env'),
        resolve(__dirname, '../../.env'),
      ],
    }),

    // Uncomment và điền appKey/appSecret thật khi dùng @nestjs/observe
    // ObserveModule.forRoot({
    //   appKey: 'YOUR_APP_KEY',
    //   appSecret: 'YOUR_APP_SECRET',
    //   serviceId: 'backend-travel-app',
    // }),

    // Supabase global module — SupabaseService có thể inject vào mọi nơi
    SupabaseModule,

    // Auth module — xử lý đăng ký, đăng nhập, bảo vệ route
    AuthModule,

    // Trips module — trip tracking, check-in, journal, expense
    TripsModule,

    // Itinerary module — thuật toán lập lịch trình tự động
    ItineraryModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
