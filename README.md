# HTCV FPL League 2026–2027

Dashboard cho giải Fantasy Premier League nội bộ HTCV. Website tổng hợp bảng xếp hạng, giải thưởng và phân tích đội hình từ dữ liệu FPL, kết hợp Google Sheets để quản lý dữ liệu và Google Apps Script làm backend.

## Chức năng

- **Tổng quan, Classic và H2H:** theo dõi thứ hạng, điểm từng vòng và kết quả đối đầu, bao gồm điểm tạm tính khi vòng đấu đang diễn ra.
- **Nhất tuần, Nhất tháng và Quỹ thưởng:** hiển thị người dẫn đầu và tiền thưởng theo điểm mới nhất; kết quả của vòng hoặc tháng chưa kết thúc được đánh dấu tạm tính.
- **Fantasy Cup và Vinh danh:** theo dõi cúp và lịch sử giải đấu.
- **Phân tích:** gợi ý captain, chuyển nhượng, sức khỏe đội hình và đối thủ H2H dựa trên mô hình điểm kỳ vọng của dự án. Bình luận và chat AI bổ sung diễn giải theo dữ liệu hiện có.
- **Số may mắn:** thống kê XSMB và điểm H2H cho các HLV được cấu hình sử dụng tính năng này.

Cấu hình mùa giải, dữ liệu hồ sơ và giao diện dự phòng được quản lý trong codebase.

## Web vận hành như thế nào?

```text
                       ┌───────────────────┐
                       │  FPL API chính thức│
                       └─────────┬─────────┘
                                 │ điểm, đội hình, lịch đấu
                                 ▼
┌──────────────┐       ┌─────────────────────┐       ┌─────────────────────┐
│ Google Sheets│◄─────►│ Google Apps Script  │◄─────►│ Frontend React/Vite │
│ dữ liệu giải │       │ xử lý, API, lịch chạy│ JSON  │ trình duyệt người xem│
└──────────────┘       └──────────┬──────────┘       └─────────────────────┘
                                  │ khi cần tư vấn AI
                                  ▼
                           Nhà cung cấp AI
```

1. **Apps Script lấy và xử lý dữ liệu FPL.** Các tác vụ nền cập nhật lịch sử, bảng Classic, H2H và giải thưởng vào Google Sheets. Các API và quy trình xử lý nằm trong [apps-script/](apps-script/).
2. **Frontend tải dữ liệu nền qua Apps Script Web App.** [fplApi.ts](web/src/services/fplApi.ts) gọi API JSON; [App.tsx](web/src/App.tsx) đưa dữ liệu vào các màn hình. Trình duyệt không đọc trực tiếp Google Sheets.
3. **Điểm live được ghép trên frontend.** Apps Script lấy điểm và đội hình từ FPL, trả qua `action=live`; web ghép vào bảng nền và tính lại thứ hạng, giải tuần/tháng để hiển thị. Điểm live là tạm tính và không được ghi đè vào Sheet. Xem [Live.gs](apps-script/Live.gs), [liveStandings.ts](web/src/services/liveStandings.ts) và [awards.ts](web/src/services/awards.ts).
4. **Phân tích và AI có luồng riêng.** Apps Script tính dữ liệu tư vấn từ FPL; khi người dùng yêu cầu, backend gửi thông tin liên quan tới nhà cung cấp AI và trả kết quả về web. AI là phần bổ sung, không thay thế bảng điểm FPL. Xem [Advisor.gs](apps-script/Advisor.gs), [AiAdvisor.gs](apps-script/AiAdvisor.gs) và [Ai.gs](apps-script/Ai.gs).

Tính năng số may mắn còn đọc dữ liệu XSMB công khai từ GitHub: [xsmbService.ts](web/src/services/xsmbService.ts) phục vụ giao diện, còn [Lucky.gs](apps-script/Lucky.gs) cung cấp dữ kiện cho chat.

## Vai trò từng thành phần

### Frontend

[web/](web/) là ứng dụng React, TypeScript, Vite và Tailwind CSS. Frontend phụ trách giao diện, gọi API, ghép điểm live với bảng nền, tính kết quả giải đang hiển thị và lưu lựa chọn giao diện/HLV trên trình duyệt. Các tab ngoài tổng quan được tải theo nhu cầu.

Nếu API nền không trả dữ liệu hợp lệ, web dùng dữ liệu dự phòng đi kèm, báo trạng thái mất kết nối và thử tải lại. Dữ liệu dự phòng không nên được xem là kết quả cập nhật của giải.

### Google Sheets

Google Sheet của giải là nơi lưu dữ liệu nền, bảng tổng hợp và các thông tin quản lý giải. Người quản lý có thể xem dữ liệu và sử dụng menu `🏆 FPL HTCV` để đồng bộ hoặc cài lịch chạy.

Một số cột theo dõi thanh toán được cập nhật thủ công và được giữ lại khi tính lại giải tuần/tháng. Sheet là ảnh chụp từ lần đồng bộ gần nhất, vì vậy có thể khác kết quả tạm tính đang hiển thị trên web trong khi vòng đấu diễn ra. Quy trình ghi và giữ các cột này nằm trong [DataProcessor.gs](apps-script/DataProcessor.gs).

### Google Apps Script

[apps-script/](apps-script/) là backend chạy trên Google: lấy dữ liệu từ FPL, tính và ghi bảng vào Sheet, cung cấp API cho web, quản lý cache và lịch đồng bộ. [WebApp.gs](apps-script/WebApp.gs) là điểm vào API; [Menu.gs](apps-script/Menu.gs) cung cấp menu trong Sheet.

Lịch trong [Triggers.gs](apps-script/Triggers.gs) gồm đồng bộ đầy đủ mỗi 6 giờ, kiểm tra mỗi giờ để cập nhật khi vòng đã được FPL chốt và cập nhật thêm khoảng 23:00 theo giờ Việt Nam. Có thể đồng bộ thủ công từ web hoặc menu Sheet. Mở web thường chỉ tải dữ liệu hiện có và dữ liệu live; nếu phát hiện vòng cần chốt, web có thể yêu cầu đồng bộ đầy đủ.

Khi tab đang hiển thị, web kiểm tra điểm live theo trạng thái trận đấu; khi tab bị ẩn, việc kiểm tra tạm dừng. Chi tiết nhịp cập nhật và cache nằm trong [liveStandings.ts](web/src/services/liveStandings.ts) và [Config.gs](apps-script/Config.gs).

## API giữa frontend và backend

Apps Script Web App nhận tham số `action` và trả JSON. Các nhóm action chính:

| Action | Mục đích |
| --- | --- |
| `dashboard`, `classic`, `h2h`, `weekly`, `monthly` | Dữ liệu tổng quan, bảng xếp hạng và giải thưởng từ Sheet |
| `live`, `season`, `h2h_schedule`, `h2h_matches` | Điểm tạm tính, trạng thái mùa giải và lịch/kết quả H2H |
| `advisor`, `advisor_hunt`, `ai_review`, `chat` | Phân tích đội hình, tìm cầu thủ, bình luận và chat AI |
| `cup`, `finance`, `player`, `players`, `config`, `status` | Dữ liệu bổ sung và trạng thái đồng bộ |
| `refresh` | Yêu cầu đồng bộ đầy đủ; cần key và có giới hạn thời gian giữa các lần chạy |

Tham số cụ thể và danh sách action hiện hành được định nghĩa trong [WebApp.gs](apps-script/WebApp.gs); cách frontend sử dụng nằm trong [fplApi.ts](web/src/services/fplApi.ts).

## Chạy frontend trên máy

```bash
cd web
npm install
npm run dev
```

Mở `http://localhost:3000`. Bản frontend trong repo đang trỏ tới Apps Script Web App được cấu hình trong [fplApi.ts](web/src/services/fplApi.ts), nên chạy local vẫn dùng backend đó. Build để kiểm tra bản production:

```bash
npm run build
npm run preview
```

## Cấu hình và triển khai

Frontend được build và triển khai trên Vercel; backend được triển khai dưới dạng Apps Script Web App. Sau khi cập nhật backend, cần tạo version và cập nhật deployment để web sử dụng mã mới. Cấu hình truy cập và khóa dịch vụ do người quản lý dự án thiết lập riêng; không lưu giá trị khóa trong README.

## License

Internal use only — HTCV Fantasy Premier League.
