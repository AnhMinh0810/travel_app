import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule, ObserveInstrument } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  // Global ValidationPipe — tự động validate tất cả DTO trong toàn bộ app.
  // whitelist: bỏ các field không khai báo trong DTO
  // forbidNonWhitelisted: trả lỗi nếu client gửi field không hợp lệ
  // transform: tự động ép kiểu (string → number, plain → class instance)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Bật CORS cho phép frontend (web, mobile) gọi API
  app.enableCors();

  const port = process.env.PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`🚀 Server đang chạy tại: http://localhost:${port}`);
}
void bootstrap();
