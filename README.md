# Chức năng kiểm thử chi tiết cho kabaxp-backend

Tài liệu này mô tả toàn bộ nhóm kiểm thử cần có cho kabaxp-backend. Mỗi phần bao gồm **kiểm thử đơn vị**, **kiểm thử tích hợp** và **kiểm thử e2e** (khi áp dụng) để dễ dàng hiện thực hóa bằng Jest/Supertest.

## Bảng kế hoạch kiểm thử
| Mô-đun/Chức năng | Mục tiêu kiểm thử | Loại test | Kịch bản chính | Công cụ/Dữ liệu | Ưu tiên | Tần suất |
| --- | --- | --- | --- | --- | --- | --- |
| Auth | Bảo vệ đăng nhập/đăng ký, làm mới token, OTP/2FA | Unit, Integration, E2E | Đăng ký; đăng nhập sai/đúng; refresh bằng fingerprint; OTP hết hạn/sai; bật/tắt 2FA; OAuth callback | Jest, Supertest, mock Mail/Redis, mẫu UA/fingerprint | P0 | Daily pipeline |
| Users | Hồ sơ cá nhân, đổi mật khẩu, avatar | Unit, Integration | Lấy/cập nhật `me`; đổi mật khẩu sai/đúng; upload MIME hợp lệ/sai; xóa avatar | Jest, mock file storage, prisma-mock | P1 | Daily pipeline |
| Company | Tạo/cập nhật công ty, thành viên, thống kê | Unit, Integration, E2E | Tạo công ty mới; cập nhật logo/domain; thêm/xóa thành viên; chuyển owner; phân trang danh sách | Jest, Supertest, prisma-mock, seed user/company | P1 | Daily pipeline |
| Roles & RBAC | Vai trò, quyền và guard | Unit, Integration | Tạo/cập nhật/xóa role trùng/không trùng; guard từ chối thiếu quyền; cập nhật quyền theo role | Jest, mock context/guard, prisma-mock | P0 | Daily pipeline |
| Jobs | CRUD job, publish/ẩn, lọc | Unit, Integration, E2E | Tạo/chỉnh sửa job; publish/unpublish; tìm kiếm theo keyword/lương/vị trí; ghim job | Jest, Supertest, seed job data | P1 | Daily pipeline |
| Applications | Ứng tuyển, đổi trạng thái, phân trang | Unit, Integration, E2E | Nộp CV MIME hợp lệ/sai; trạng thái accept/reject/review; lịch sử thay đổi; lọc theo job/status | Jest, Supertest, mock storage, prisma-mock | P1 | Daily pipeline |
| Interviews | Lên lịch, cập nhật kết quả, hủy | Unit, Integration | Tạo lịch tránh trùng; gửi mail mời; cập nhật kết quả và đồng bộ application; hủy và giải phóng slot | Jest, mock Mail, prisma-mock | P1 | Daily pipeline |
| Question Banks & Questions | CRUD ngân hàng/câu hỏi, import/export | Unit, Integration | Tạo/cập nhật/xóa bank; CRUD câu hỏi trắc nghiệm/tự luận; bắt buộc đáp án; import/export tránh duplicate | Jest, mock file parser, prisma-mock | P2 | Weekly |
| Rubrics | Tạo rubric, tính điểm | Unit, Integration | Validate trọng số = 100%; tính điểm tự động; làm tròn số; xử lý thiếu/thừa trọng số | Jest | P2 | Weekly |
| Files | Upload/download/xóa file | Unit, Integration | Upload CV/avatar/logo MIME hợp lệ; vượt giới hạn kích thước; download sai quyền; xóa và cập nhật reference | Jest, mock storage, Supertest | P1 | Daily pipeline |
| Mail | Render và gửi email | Unit | Render template thiếu biến; queue gửi; retry khi SMTP lỗi | Jest, mock mailer | P2 | Weekly |
| Cache | TTL, chiến lược cache | Unit, Integration | Lưu/đọc/invalid cache; cache-first/refresh; Redis lỗi fallback | Jest, mock Redis | P2 | Weekly |
| AI & Gợi ý | Sinh CV/cover letter, gợi ý job/ứng viên | Unit, Integration | Mock gọi LLM timeout; output rỗng; giới hạn số lượng gợi ý; cache kết quả; input thiếu | Jest, mock HTTP/LLM, cache stub | P2 | Weekly |
| Home & Plan | Dashboard, gói dịch vụ | Unit, Integration | Tổng hợp số liệu dashboard có phân quyền; tạo/cập nhật plan; giới hạn tính năng, ngày hết hạn, nâng/giảm cấp | Jest, prisma-mock | P2 | Weekly |
| Subscriptions & Payments | Stripe session, webhook, gia hạn/hủy | Integration, E2E | Tạo session với currency/amount hợp lệ/sai; webhook success/fail; gia hạn/hủy cập nhật trạng thái & email | Jest, Supertest, mock Stripe/webhook payload | P0 | Daily pipeline |
| Recommendation & Suggest | Lưu gợi ý, lọc kết quả | Unit, Integration | Lưu phản hồi người dùng; lọc theo ngữ cảnh; kiểm tra log | Jest, prisma-mock | P3 | Weekly |
| Common helpers | Pipes/guards/DTO | Unit | Validate schema; transform null/undefined; chuyển đổi ngày/chuỗi; logging lỗi | Jest | P0 | Daily pipeline |
| E2E tổng thể | Luồng người dùng chính | E2E | Đăng ký -> xác thực email -> đăng nhập -> tạo công ty -> tạo job -> ứng tuyển -> lịch phỏng vấn -> đánh giá -> chốt kết quả -> tạo subscription | Nest testing module + Supertest, prisma in-memory, mock Mail/Stripe/LLM | P0 | Daily pipeline |

## 1. Auth (`src/auth`)
- **Đăng ký**: kiểm tra parse `RegisterDto`, gọi `auth.register`, gửi email xác thực qua `MailService`, phản hồi `PublicUser` không có `null`.
- **Đăng nhập**: hợp lệ/không hợp lệ, khóa fingerprint, đọc `user-agent`, trả về `TokenPair` chuẩn hóa.
- **Làm mới token**: body thiếu fingerprint, fingerprint từ header, refresh token quá ngắn, UA trống, trả về access/refresh mới.
- **OTP**: yêu cầu và xác minh OTP (thành công, sai mã, hết hạn, vượt giới hạn), gửi email/sms khi cần.
- **2FA**: bật/tắt và xác minh 2FA, sai mã, sai thời gian, user không bật 2FA.
- **Quên mật khẩu**: yêu cầu reset, token không hợp lệ/hết hạn, đặt lại thành công, kiểm tra cập nhật `lastLoginAt` nếu có.
- **Đăng nhập OAuth**: callback Google/LinkedIn với trạng thái hợp lệ/sai, người dùng mới/tồn tại, liên kết tài khoản.
- **Route bảo vệ**: `JwtAccessGuard` và `AuthUser` decorator đọc payload, từ chối token sai, hết hạn, thiếu scope.

## 2. Users (`src/users`)
- Lấy hồ sơ cá nhân (`me`), cập nhật hồ sơ với các trường tùy chọn/nullable, từ chối dữ liệu sai kiểu.
- Đổi mật khẩu: mật khẩu cũ sai/đúng, chính sách độ mạnh, đồng bộ đăng xuất refresh token cũ.
- Quản lý avatar: upload hợp lệ, loại MIME sai, xóa avatar khôi phục giá trị mặc định.

## 3. Company (`src/company`)
- Tạo/cập nhật công ty: validate tên, domain, logo; kiểm tra quyền chủ sở hữu.
- Quản lý thành viên: thêm/xóa người dùng, vai trò không hợp lệ, ngăn trùng email, chuyển quyền owner.
- Thống kê: truy xuất danh sách/chi tiết công ty với phân trang và bộ lọc.

## 4. Roles & RBAC (`src/roles`, `src/rbac`)
- Tạo/cập nhật/xóa vai trò, không cho phép trùng tên trong cùng công ty.
- Áp dụng quyền: middleware/guard từ chối khi user thiếu quyền; cho phép khi đủ quyền; cache quyền trong request.
- Kiểm tra mapping vai trò–quyền khi đổi role, thu hồi quyền ngay lập tức ở API bảo vệ.

## 5. Jobs (`src/jobs`)
- Tạo/chỉnh sửa job: validate `description`/`salaryRange`, chuẩn hóa `describeJob`.
- Xuất bản/ẩn job: trạng thái chuyển đổi, không cho phép ứng viên chỉnh sửa.
- Tìm kiếm và lọc: query theo từ khóa, mức lương, vị trí; sắp xếp theo ngày tạo; kiểm tra `insensitive contains`.
- Ghim/ưu tiên: job được ghim nằm đầu danh sách, hủy ghim trả về thứ tự mặc định.

## 6. Applications (`src/applications`)
- Ứng tuyển: gửi CV, kiểm tra MIME, lưu liên kết file, trạng thái khởi tạo `pending`.
- Đổi trạng thái: accept/reject/review, ghi lại lịch sử, trigger email thông báo.
- Phân trang/listing: kết hợp bộ lọc job, ứng viên, trạng thái; trả về tổng số trang.

## 7. Interviews (`src/interview`)
- Tạo lịch phỏng vấn: validate thời gian, tránh chồng lịch, gửi mail mời.
- Cập nhật kết quả: pass/fail/pending, tính điểm rubric, đồng bộ trạng thái application.
- Hủy lịch: thông báo ứng viên, giải phóng slot.

## 8. Question Banks & Questions (`src/question-banks`, `src/questions`)
- Ngân hàng câu hỏi: tạo/cập nhật/xóa, gán quyền truy cập theo role.
- Câu hỏi: CRUD, validate loại (trắc nghiệm/tự luận), bắt buộc đáp án với trắc nghiệm, random lấy câu hỏi theo tag/độ khó.
- Import/export: parse file, kiểm tra duplicate, phản hồi lỗi rõ ràng.

## 9. Rubrics (`src/rubrics`)
- Tạo rubric: validate thang điểm, tổng trọng số = 100%.
- Đánh giá: tính điểm tự động từ rubric, xử lý trọng số thiếu/thừa, làm tròn số điểm.

## 10. Files (`src/files`)
- Upload/download: loại MIME cho CV/avatar/logo, kích thước giới hạn, trả về URL/ký tự ký; từ chối truy cập file của người khác.
- Xóa file: xóa vật lý/lưu trữ, cập nhật reference trong DB.

## 11. Mail (`src/mail`)
- Gửi email: render template, fallback khi thiếu biến, queue gửi; log lỗi SMTP và thử lại.

## 12. Cache (`src/cache`)
- Lưu/đọc/invalid cache: TTL hết hạn, key không tồn tại, chiến lược cache-first/refresh, fallback khi Redis lỗi.

## 13. AI & Gợi ý (`src/ai-cv`, `src/suggest`, `src/recommendation-ai`)
- Sinh CV/cover letter: mock gọi HuggingFace/LLM, timeout, kết quả rỗng, validate đầu ra.
- Gợi ý công việc/ứng viên: kiểm tra thuật toán đề xuất, giới hạn số lượng, cache kết quả, xử lý input thiếu.

## 14. Home & Plan (`src/home`, `src/plan`)
- Trang chủ: tổng hợp số liệu dashboard, cache, kiểm tra quyền truy cập dữ liệu theo role.
- Gói dịch vụ: tạo/cập nhật plan, kiểm tra giới hạn tính năng, ngày hết hạn, nâng cấp/giảm cấp.

## 15. Subscriptions & Payments (`src/subscriptions`)
- Tạo subscription: khởi tạo Stripe session, validate currency/amount, webhook thành công/thất bại.
- Gia hạn/hủy: xử lý id không tồn tại, cập nhật trạng thái, gửi email/hoá đơn.

## 16. Recommendation & Suggest (`src/suggest`)
- Lưu gợi ý của người dùng, lọc kết quả theo ngữ cảnh, ghi log phản hồi.

## 17. Common helpers (`src/common`, `src/shared`, `src/common-ai`)
- Validate helper (pipe/guard/filter): lỗi định dạng trả về chuẩn, logging error, transform dữ liệu.
- DTO/Zod schema: parse thành công/thất bại, chuẩn hóa null/undefined, chuyển đổi kiểu ngày/chuỗi.

## 18. E2E tổng thể (`test/app.e2e-spec.ts` mở rộng)
- Khởi tạo ứng dụng Nest với Prisma mock/in-memory, chạy luồng end-to-end: đăng ký -> xác thực email -> đăng nhập -> tạo công ty -> tạo job -> ứng tuyển -> lên lịch phỏng vấn -> đánh giá -> chốt kết quả -> tạo subscription.
- Đảm bảo bảo mật: CORS, rate limit throttler, helmet header cơ bản, JWT bảo vệ route.

### Ghi chú hiện thực
- Dùng **Jest** cho unit/integration và **Supertest** cho e2e.
- Mock các dịch vụ ngoài (Prisma, Redis, Stripe, Mail, HuggingFace) bằng factory hoặc provider override.
- Dùng **prisma-mock** hoặc SQLite in-memory cho service phụ thuộc database để kiểm tra truy vấn phức tạp.
- Mỗi module nên có test coverage >80% với đường dẫn `src/**/**/*.spec.ts` tương ứng.