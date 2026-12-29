# دانش — پلتفرم آموزشی فارسی

Android، iOS و وب (Expo) با FastAPI، PostgreSQL، Celery/Redis، MinIO، Manim و Remotion.

## اجرا با Docker
نیازمند Linux، Docker و Compose v2 و حدود ۸ گیگابایت فضای دیسک.

```bash
./scripts/setup-env.sh              # ساخت .env با رمزهای تصادفی (رمز مدیر داخل آن است)
docker compose up -d --build        # وب: http://localhost:8080
set -a; . ./.env; set +a
docker compose run --rm -e API_URL=http://api:8000 -e SEED_PASSWORD -e ADMIN_USERNAME -e ADMIN_PASSWORD api python seed.py
```
داده‌ی نمونه: کاربران `teacher_demo` و `student_demo` (رمز: `SEED_PASSWORD`)، یک ویدیوی ریاضی، آزمایش فیزیک با ویدیو و آزمایش شیمی.

## توسعه
```bash
npm ci
EXPO_PUBLIC_API_URL=http://<IP>:8080 npm run start --workspace @danesh/mobile
```
برای گوشی واقعی در `.env` مقدار `WEB_BIND=0.0.0.0` بگذارید (فقط در شبکه‌ی امن). شبیه‌ساز اندروید به‌طور پیش‌فرض `http://10.0.2.2:8080` را استفاده می‌کند.
در موبایل `expo-gl` و راست‌به‌چپ اجباری لازم است؛ از development build استفاده کنید.

## تست
```bash
npm run lint && npm run typecheck && npm test          # کلاینت و منطق مشترک
# pytest: نیازمند PostgreSQL (danesh_test)، Redis، MinIO و ایمیج danesh-sandbox:1
cd services/api && pip install -r requirements-dev.txt && pytest
node services/renderer/test-render.mjs scene.json      # قطعیت و تطابق پیکسلی
npm run e2e                                            # Playwright روی پشته‌ی بالا + داده‌ی نمونه (متغیرهای .env)
python scripts/load_test.py                            # RATE_LIMIT_FACTOR=50
maestro test -e USER=... -e PASS=... e2e/maestro/student.yaml
```

## ساخت APK و iOS با EAS
```bash
cd apps/mobile
npm i -g eas-cli && eas login && eas init
# در eas.json مقدار EXPO_PUBLIC_API_URL را آدرس HTTPS سرور خود کنید و شناسه‌ی بسته را در app.json تغییر دهید
eas build -p android --profile preview      # APK
eas build -p android --profile production   # AAB
eas build -p ios --profile production       # نیازمند حساب Apple Developer
```

## استقرار
1. `ALLOWED_ORIGINS=https://دامنه` و `COOKIE_SECURE=true`؛ `RATE_LIMIT_FACTOR=1`.
2. جلوی پورت ۸۰۸۰ یک reverse proxy با TLS (مثلاً Caddy) بگذارید و هدر `X-Real-IP` را به IP واقعی تنظیم کنید (`set_real_ip_from` در `deploy/nginx.conf`)، وگرنه rate limit همه را یک IP می‌بیند.
3. runner به Docker socket دسترسی دارد: ترجیحاً روی ماشین جدا، rootless، با `SANDBOX_RUNTIME=runsc` (gVisor).
4. MinIO دیگر ایمیج رسمی منتشر نمی‌کند؛ بیلد Chainguard با digest قفل شده است. می‌توانید هر سرویس سازگار با S3 را جایگزین کنید.

## پشتیبان‌گیری و بازیابی
```bash
./scripts/backup.sh                       # backups/<زمان>/{db.dump,objects.tar}
./scripts/restore.sh backups/<زمان>       # داده‌ی فعلی جایگزین می‌شود
```
پوشه‌ی پشتیبان داده‌ی دانش‌آموزان دارد؛ رمزنگاری و خارج از سرور نگه دارید.

## مستندات
`docs/`: architecture، design، security، scene3d، progress.

گزارش تست‌ها، محدودیت‌ها و کارهای باقی‌مانده: `docs/report.md`.
