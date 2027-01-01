# معماری، مدل داده و قرارداد API

## ساختار monorepo
```
danesh/
  apps/mobile        کلاینت Expo (Android / iOS / Web) با Expo Router
  packages/shared    types، کلاینت API، parser فرمول، فیزیک، شیمی، منطق صحنه (مشترک بین آزمایشگاه و ویدیو)
  services/api       FastAPI + SQLAlchemy + Alembic + Celery
  services/sandbox   ایمیج یک‌بارمصرف اجرای کد معلم (Manim و scene3d)
  services/runner    تنها سرویسی که Docker socket دارد
  services/renderer  رندر Remotion (ایزوله، بدون رمز و دیتابیس)
  python/scene3d     کتابخانه‌ی تعریف صحنه
```

## جریان کلی
```
کلاینت ──HTTP/WS──> nginx(web) ──> api ──> PostgreSQL / Redis / MinIO
                                    │ صف Celery
                                   worker ──(شبکه‌ی داخلی + توکن)──> runner ──docker run──> sandbox
                                         └──(شبکه‌ی داخلی + توکن)──> renderer (Remotion)
```
وضعیت کارها در Redis منتشر و با WebSocket به مالک کار ارسال می‌شود.

## مدل داده
| جدول | فیلدهای اصلی |
|---|---|
| users | id, username (یکتا), display_name, password_hash (Argon2id), role, is_active |
| teacher_requests | user_id, note, status, decided_by |
| refresh_tokens | user_id, family_id, token_hash, expires_at, used_at, revoked_at |
| audit_logs | actor_id, action, target, ip, meta |
| courses | teacher_id, title, description, invite_code, status |
| chapters | course_id, title, position, status |
| topics (بخش) | chapter_id, title, position, status |
| section_items | topic_id, kind (lesson \| assignment \| lab), position, title, body, font, assignment_id, video_job_id, scene, scene_video_job_id |
| enrollments | course_id, student_id |
| progress | topic_id, student_id |
| jobs | owner_id, topic_id, kind (manim \| scene_compile \| scene_video), quality, code, scene_input, status, error, output_key, result |

هیچ ایمیل، شماره تلفن یا تاریخ تولدی ذخیره نمی‌شود.

## قرارداد API (پیشوند `/api`)
احراز هویت: وب با کوکی HttpOnly و هدر `X-CSRF-Token`؛ موبایل با هدر `X-Client: mobile` و `Authorization: Bearer`.
خطاها: `{"detail": "پیام فارسی"}`.

| روش و مسیر | نقش | توضیح |
|---|---|---|
| POST /auth/register, /auth/login, /auth/refresh, /auth/logout | عمومی | ثبت‌نام فقط دانش‌آموز می‌سازد |
| GET /auth/me ، DELETE /auth/me | کاربر | حذف حساب با تأیید رمز |
| POST /auth/password | کاربر | تغییر رمز؛ همه‌ی نشست‌های دیگر باطل می‌شوند |
| POST /admin/users/{id}/reset-password | مدیر | رمز موقت یک‌بارنمایش؛ برای حساب مدیر مجاز نیست |
| POST /auth/teacher-request | دانش‌آموز | درخواست معلمی |
| GET /admin/teacher-requests ، POST /admin/teacher-requests/{id} | مدیر | تأیید یا رد |
| GET /admin/users ، PATCH /admin/users/{id} ، GET /admin/audit | مدیر | |
| GET/POST /courses ، GET/PATCH/DELETE /courses/{id} | معلم مالک (خواندن: عضو) | |
| POST /courses/join | دانش‌آموز | کد دعوت |
| GET /courses/{id}/students | معلم مالک | پیشرفت |
| POST /courses/{id}/chapters ، PATCH/DELETE /chapters/{id} | معلم مالک | |
| POST /chapters/{id}/topics ، GET/PATCH/DELETE /topics/{id} | معلم مالک (خواندن: عضو) | |
| POST /topics/{id}/items ، PUT /topics/{id}/items/order ، PATCH/DELETE /items/{id} | معلم مالک | توالی بخش |
| PUT /courses/{id}/order | معلم مالک | ترتیب فصل‌ها و سرفصل‌ها |
| POST /topics/{id}/complete | دانش‌آموز عضو | |
| GET /templates | معلم | قالب‌های کد |
| GET /dashboard | معلم، دانش‌آموز | آمار و کارهای پیش رو / در انتظار تصحیح (فقط داده‌ی خود کاربر) |
| GET /courses/{id}/gradebook | معلم مالک | نمره‌ی همه‌ی تکلیف‌ها و آزمون‌ها |
| POST /courses/{id}/announcements | معلم مالک | اعلان به اعضای درس منتشرشده (۱۰ بار در ۱۰ دقیقه) |
| POST /courses/{id}/invite-code | معلم مالک | کد تازه؛ کد قبلی باطل می‌شود |
| DELETE /courses/{id}/students/{student_id} | معلم مالک | حذف عضو از درس |
| POST /topics/{id}/jobs ، GET /topics/{id}/jobs ، GET /jobs/{id} | معلم مالک | manim یا scene_compile یا scene_video |
| POST /jobs/{id}/publish | معلم مالک | اتصال خروجی به سرفصل |
| GET /jobs/{id}/link | مالک یا عضو (فقط منتشرشده) | لینک امضاشده‌ی موقت |
| GET /files/{job_id}?exp&sig | دارنده‌ی لینک | پشتیبانی از Range |
| WS /ws/events | کاربر | فقط رویدادهای خودش |

## قرارداد صحنه (نسخه‌ی ۱)
JSON Schema در `packages/shared/scene.schema.json` و اعتبارسنجی سرور در `services/api/app/scene_schema.py`.
عبارت‌های حرکت با parser اختصاصی (بدون eval) ارزیابی می‌شوند.

## افزوده‌های مرحله‌ی ۵ و ۶
جدول‌ها: uploads، assignments، submissions (هر ارسال یک نسخه)، quizzes، attempts، threads، messages، notifications.

| مسیر | توضیح |
|---|---|
| POST /uploads ، GET /uploads/{id}/link | تصویر، PDF، متن تا ۵MB؛ لینک موقت پس از بررسی مجوز |
| GET/POST /topics/{id}/assignments ، GET/PUT/DELETE /assignments/{id} | |
| POST /assignments/{id}/submissions ، POST /submissions/{id}/grade | تاریخچه، نمره، درخواست اصلاح |
| GET/POST /topics/{id}/quizzes و /chapters/{id}/quizzes ، GET/PATCH/PUT/DELETE /quizzes/{id} | PUT فقط پیش از اولین تلاش |
| POST /quizzes/{id}/attempts ، GET /attempts/{id} ، PUT /attempts/{id}/answers ، POST /attempts/{id}/submit | زمان و نمره فقط در سرور |
| GET /threads ، POST /topics/{id}/threads ، GET/PATCH /threads/{id} ، POST /threads/{id}/messages | هنگام آزمون: ۴۲۳ |
| GET /notifications ، POST /notifications/read | |
| WS /ws/events | رویدادهای job، notification، read (جایگزین /ws/jobs) |
