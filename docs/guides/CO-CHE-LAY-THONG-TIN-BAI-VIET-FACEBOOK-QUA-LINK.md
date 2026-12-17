# Cơ chế Lấy Thông tin Bài viết & Fanpage Facebook qua Link

Tài liệu này mô tả chi tiết toàn bộ kiến trúc, luồng xử lý kỹ thuật, thuật toán bóc tách dữ liệu chống nhiễu và cấu trúc lưu trữ của tính năng **Quét số liệu bài viết & theo dõi Fanpage qua link** trong phân hệ **Quản lý Page Facebook**.

---

## 1. Nguyên tắc Bảo mật Cốt lõi: 0% Đụng chạm Phiên Chrome của Via

Hệ thống được thiết kế theo nguyên tắc **cách ly tuyệt đối** với tài khoản Via đang nuôi/quản lý Page:

- **Không dùng Chrome của Via**: Tuyệt đối không kết nối vào cổng CDP (`openSessions`) của cửa sổ Chrome Via đang mở.
- **Không dùng Cookie hay Token cá nhân của Via**: Không đọc `c_user`, `xs` hay bất kỳ cookie đăng nhập nào của Via để đi quét bài viết.
- **Không đi qua Proxy nuôi Via khi quét hàng loạt**: Tránh hoàn toàn nguy cơ Facebook đánh dấu bất thường (checkpoint / hạn chế tính năng) cho tài khoản Via.
- **Tách biệt hoàn toàn "Quét số liệu" và "Phân tích AI"**:
  - Bấm **Quét**: Chỉ thu thập số liệu thực tế từ Facebook và lưu xuống ổ cứng (`post.json`, `page.json`, `_strategy_snapshot.md`), **không** tự ý gọi API AI.
  - Bấm **Phân tích AI**: Khi người dùng chủ động yêu cầu, Giám đốc Marketing AI mới đọc toàn bộ dữ liệu nổi + dữ liệu chuyên sâu đã quét để lập kế hoạch 3 bài tiếp theo (`_ai_marketing_plan.json`).

---

## 2. Sơ đồ Tổng quan Luồng Quét 3 Tầng (3-Tier Fallback Pipeline)

Hàm trung tâm `fetchFacebookPostMetricsByUrl(rawUrl, graphAccessToken)` sử dụng cơ chế **3 tầng dự phòng tuần tự** để vừa đạt tốc độ nhanh nhất, vừa đảm bảo tỷ lệ lấy được dữ liệu cao nhất kể cả với link chia sẻ rút gọn (`/share/p/...`):

```mermaid
flowchart TD
    A["Nhận Link bài viết Facebook (rawUrl)"] --> B["Chuẩn hóa & Kiểm tra Whitelist Domain\n(normalizeAndValidateFacebookUrl)"]
    B --> C{"Có Page Access Token\n& tách được Post ID?"}
    C -- "Có" --> D["Tầng 1: Meta Graph API v21.0\n(source: graph_api)"]
    D -- "Thành công" --> Z["Hợp nhất Dữ liệu (mergePostMetricsInsights)\n& Lưu post.json"]
    C -- "Không / Chưa rõ ID (/share/p/)" --> E["Tầng 2: HTTP Public Fetch trực tiếp\n(source: public)"]
    D -- "Token hết hạn / Lỗi quyền" --> E
    E --> F{"Link gốc là /share/p/ đã\nredirect ra Post ID thật\n& Page có Graph Token?"}
    F -- "Có" --> D2["Thử lại Tầng 1: Meta Graph API v21.0\nvới Post ID sau redirect"]
    D2 -- "Thành công" --> Z
    F -- "Không" --> G["Bóc tách Relay JSON cô lập & Meta HTML\n(parseFacebookEngagementPayload)"]
    D2 -- "Thất bại" --> G
    G -- "Khớp số liệu (matched = true)" --> Z
    G -- "HTML tĩnh thiếu dữ liệu SSR" --> H["Tầng 3: Chrome Headless Ẩn danh Cách ly\nprofile _fb_public_scanner qua CDP\n(source: scanner_chrome)"]
    H --> I["Đợi DOM render 3.6s -> Trích xuất Script Relay + Meta + Text\n-> Đóng Chrome ngay lập tức"]
    I -- "Khớp số liệu" --> Z
    I -- "Bài riêng tư / Link hỏng" --> ERR["Trả lỗi hướng dẫn kiểm tra quyền Công khai"]
```

---

## 3. Chuẩn hóa URL & Các Định dạng Link Hỗ trợ

Trước khi quét, mọi đường dẫn đều đi qua `normalizeAndValidateFacebookUrl`:

1. **Tự động bổ sung giao thức**: Nếu người dùng dán `facebook.com/...` thiếu `https://`, hệ thống tự động chuẩn hóa thành `https://...`.
2. **Kiểm tra Whitelist tên miền (`FB_ALLOWED_HOST_SUFFIXES`)**: Chỉ chấp nhận các tên miền chính thức của Meta gồm:
   - `*.facebook.com` (`www.facebook.com`, `m.facebook.com`, `web.facebook.com`, ...)
   - `*.fb.watch` / `fb.watch`
   - `*.fb.com` / `fb.com`
3. **Các cấu trúc URL bài viết được hỗ trợ**:
   - Link Permalink chuẩn có Page ID: `https://www.facebook.com/permalink.php?story_fbid=<post_id_hoặc_pfbid>&id=<page_id>`
   - Link theo Username hoặc Page ID: `https://www.facebook.com/<username_hoặc_page_id>/posts/<pfbid_hoặc_số>`
   - Link nút Chia sẻ đời mới (rút gọn): `https://www.facebook.com/share/p/<mã>/`, `https://www.facebook.com/share/v/<mã>/`, `https://www.facebook.com/share/r/<mã>/`
   - Link Ảnh lẻ: `https://www.facebook.com/photo/?fbid=<id>&set=...` hoặc `photo.php?fbid=<id>`
   - Link Video / Reels: `https://www.facebook.com/<page>/videos/<id>`, `https://www.facebook.com/reel/<id>`, `https://fb.watch/<mã>/`

---

## 4. Chi tiết Kỹ thuật 3 Tầng Thu thập Số liệu

### 4.1. Tầng 1 — Official Meta Graph API v21.0 (`source: "graph_api"`)

- **Điều kiện kích hoạt**: Fanpage được cấu hình **Page Access Token** (lưu mã hóa chuẩn `AES-256-GCM` với tiền tố `ag1.` trong file `facebook-page-tokens.json`).
- **Cách dựng `graphPostId` (`extractFacebookGraphPostId`)**:
  - Nếu URL có sẵn cả `pageId` và `postId` (ví dụ `permalink.php?story_fbid=123&id=999` hoặc `/999/posts/123`) → ghép trực tiếp `999_123`.
  - Nếu URL chỉ có `postId` hoặc `pfbid...` → hệ thống gọi `GET https://graph.facebook.com/v21.0/me?fields=id` bằng token của Page để lấy `pageId` rồi tự ghép thành `<pageId>_<postId>`.
- **Hai chế độ truy vấn tự động hạ cấp (Rich → Basic Fallback)**:
  - **Truy vấn đầy đủ (Rich Query)**: Lấy trọn bộ 7 loại cảm xúc riêng biệt (`LIKE`, `LOVE`, `CARE`, `HAHA`, `WOW`, `SAD`, `ANGRY`), tổng bình luận + 5 bình luận mẫu mới nhất (`comments.limit(5).summary(total_count)`), lượt chia sẻ (`shares`), loại đính kèm (`attachments{media_type,type}`), giờ đăng gốc (`created_time`) và nhóm chỉ số sâu `insights.metric(post_impressions,post_impressions_unique,post_engaged_users,post_clicks_by_type,post_negative_feedback)`.
  - **Truy vấn cơ bản (Basic Fallback)**: Nếu token thiếu quyền `read_insights`, hệ thống tự động gọi lại bản rút gọn (`reactions.summary(total_count)`, `comments.summary(total_count)`, `shares`, `created_time`) để vẫn lấy được số liệu tương tác chính xác.

### 4.2. Tầng 2 — HTTP Public Fetch Tốc độ cao (`source: "public"`)

- **Cơ chế**: Gửi HTTP `GET` trực tiếp từ Node.js (`AbortSignal.timeout(12000)`, `redirect: "follow"`) mà không cần mở trình duyệt (thời gian phản hồi trung bình chỉ `0.4s – 1.2s`).
- **Bộ Header giả lập trình duyệt Desktop thực thụ**:
  - `User-Agent`: Chrome Desktop trên Windows 10/11
  - `Accept`: `text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8`
  - `Accept-Language`: `en-US,en;q=0.9,vi;q=0.8`
  - `Sec-Fetch-Dest: document`, `Sec-Fetch-Mode: navigate`, `Sec-Fetch-Site: none`, `Sec-Fetch-User: ?1`, `Upgrade-Insecure-Requests: 1`
- **Giải mã tự động link `/share/p/`**:
  - Khi Facebook chuyển hướng HTTP hoặc trả về thẻ `<meta property="og:url" content="...">` / `<link rel="canonical" href="...">`, hệ thống cập nhật lại URL đích thực (`resolvedPublicUrl`) để:
    1. Thử lại Tầng 1 Graph API nếu Page có token nhưng ban đầu link `/share/p/` không chứa Post ID.
    2. Trích xuất đúng `storyId` của bài viết nhằm khoanh vùng dữ liệu JSON chính xác ở bước bóc tách.

### 4.3. Tầng 3 — Chrome Headless Ẩn danh Cách ly qua CDP (`source: "scanner_chrome"`)

- **Khi nào kích hoạt**: Khi HTML tĩnh ở Tầng 2 không chứa đủ khối Relay JSON (ví dụ Facebook yêu cầu chạy JavaScript mới đổ dữ liệu tương tác đối với một số định dạng Reel/Video/Photo).
- **Cơ chế thực thi (`evaluateUrlInIsolatedPublicBrowser`)**:
  - Xếp hàng tuần tự qua `scannerQueue` để đảm bảo tại một thời điểm chỉ có **1 tiến trình Chrome quét ngầm** hoạt động, không gây nghẽn RAM/CPU khi quét hàng loạt 10–30 bài.
  - Khởi chạy Chrome/Edge bản gốc trên máy với thư mục dữ liệu riêng biệt `<AppDataDir>/_fb_public_scanner` (hoàn toàn sạch, không đăng nhập bất kỳ tài khoản Facebook nào).
  - Cờ khởi chạy (`HEADLESS_SCANNER_FLAGS`): `--headless=new`, `--disable-gpu`, `--no-first-run`, `--no-default-browser-check`, `--disable-blink-features=AutomationControlled`, `--window-size=1280,900`.
  - Kết nối giao thức Chrome DevTools Protocol (CDP) trên cổng TCP cấp phát động, chờ `3600ms` (`CDP_METRICS_SETTLE_MS`) cho React/Relay của Facebook render xong.
  - Chạy biểu thức `CDP_EVAL_DOM_EXPR` thu thập:
    - `location.href` (URL sau cùng sau mọi bước redirect JS).
    - Toàn bộ thẻ `<meta>`, `<link rel="canonical">` và chỉ những thẻ `<script>` có chứa từ khóa dữ liệu tương tác (`reaction_count|comment_count|share_count|total_count|subscription_target_id`).
    - `document.body.innerText` (văn bản hiển thị trên trang).
  - Đóng tiến trình trình duyệt ngay trong khối `finally` (`Browser.close` + `stopNativeChrome`).

---

## 5. Thuật toán Bóc tách Relay JSON Cô lập Đúng Bài viết (Chống Nhiễu 100%)

### 5.1. Bài toán thực tế trên trang công khai Facebook

Khi mở một link bài viết công khai, mã nguồn HTML của Facebook luôn chứa **2 bẫy nhiễu lớn**:
1. **Nhiễu từ danh sách bài viết khác của Page nằm bên dưới**: Một bài ghim hoặc bài viral cũ có `4.6K` lượt thích nằm ngay trong cùng payload HTML, dễ khiến regex toàn trang lấy nhầm số `4,600` cho một bài mới đăng chỉ có `12` lượt thích.
2. **Nhiễu từ chính chữ mồi tương tác trong Caption**: Ví dụ caption viết *"Can we get 1,000 comments saying 'We're with you, Patrick!' Let's make it happen!"* — nếu quét chữ thông thường sẽ bắt nhầm `1,000 comments` thay vì số bình luận thực tế là `325`.

### 5.2. Giải pháp: Cô lập Lát cắt JSON (`extractTargetRelayJsonScope`)

Trước khi đọc con số, hệ thống **cắt riêng khối JSON `feedback` của đúng bài viết mục tiêu** theo 3 mức neo ưu tiên:

1. **Neo theo `storyId` từ URL (`extractTargetStoryIdentifier`)**:
   - Tách ID bài viết từ `story_fbid`, `/posts/<id>`, `/videos/<id>`, `/reel/<id>` hoặc `fbid`.
   - Tìm vị trí `"subscription_target_id":"<storyId>"` hoặc mã Base64 của chuỗi `feedback:<storyId>` (`ZmVlZGJhY2s6...`).
   - Mở cửa sổ trích xuất dữ liệu quanh neo đó và **cắt đứt ngay lập tức** nếu bắt gặp `"subscription_target_id":"<id_khác>"` của bài viết kế tiếp trên bảng tin.
2. **Neo theo Renderer Permalink chính thức**:
   - Với link `pfbid...` (không chứa ID số trực tiếp trên URL), hệ thống tìm điểm đánh dấu `"__typename":"XFBCommentListRendererForCommentsAPIPermalink"` (chỉ xuất hiện duy nhất ở khung bình luận của bài viết đang mở), lùi về đầu đối tượng `"feedback":{` chứa nó và cắt đứt ngay trước `subscription_target_id` ngoại lai tiếp theo.
3. **Neo theo khối `subscription_target_id` đầu tiên có chặn biên**:
   - Dùng cho các định dạng trang đặc thù không có permalink renderer, vẫn đảm bảo cắt biên ngay khi sang bài thứ 2.

### 5.3. Thứ tự Ưu tiên Bóc tách Con số (`parseFacebookEngagementPayload`)

Sau khi đã có vùng `relayScope` sạch của riêng bài viết mục tiêu:

| Chỉ số | Nguồn Ưu tiên 1 (Relay JSON cô lập — Chính xác tuyệt đối) | Nguồn Dự phòng (Thẻ `<meta>` & `innerText` đã lọc nhiễu) |
| :--- | :--- | :--- |
| **Lượt thích / Cảm xúc (`reactions`)** | `"reaction_count":{"count":N}` → `"reactors":{"count":N}` (ngoài vùng bình luận con) | `<meta name="description">` (`1.2K likes`, `1,108 reactions`) → dòng ngắn trong `innerText` (`All reactions:\n1,108`) |
| **Bình luận (`comments`)** | `"comment_rendering_instance":{"comments":{"total_count":N}}` → `"total_comment_count":N` → `"comments":{"total_count":N}` | `<meta name="description">` (`325 comments`) → dòng độc lập `< 90` ký tự không chứa dấu ngoặc kép/chấm than trong `innerText` |
| **Chia sẻ (`shares`)** | `"share_count":{"count":N}` → `"reshares":{"count":N}` | `<meta name="description">` (`9 shares`) → dòng ngắn độc lập (`9 lượt chia sẻ`) |
| **Tiếp cận / Lượt xem (`reach`)** | `"seen_by_count":{"count":N}` → `"play_count":N` → `"video_view_count":N` | `<meta>` hoặc dòng ngắn (`12.4K views` / `lượt xem`) |

> **Bộ giải mã số rút gọn đa định dạng (`parseCompactMetricNumber`)**: Xử lý chính xác cả phân cách hàng nghìn kiểu Anh/Việt lẫn hậu tố viết tắt: `1,108` → `1108`, `3.3K` → `3300`, `1,5K` → `1500`, `1.2M` → `1200000`, `4,2 N` → `4200`, `1,8 Tr` → `1800000`.

---

## 6. Cấu trúc Dữ liệu Thu thập: Hiển thị UI vs Lưu ngầm cho AI

Hệ thống giữ giao diện thẻ bài viết gọn gàng dễ nhìn, nhưng ở tầng dữ liệu dưới ổ cứng (`post.json`) sẽ **lưu trọn bộ mọi tín hiệu chuyên sâu** mà Facebook trả về để phục vụ **Giám đốc Marketing AI**.

### 6.1. Nhóm chỉ số hiển thị trực tiếp trên Giao diện (`FacebookPostMetrics`)

| Trường (`post.json -> metrics`) | Hiển thị trên UI | Ý nghĩa |
| :--- | :--- | :--- |
| `reactions` | Icon Trái tim (`1,108`) | Tổng tất cả lượt thả cảm xúc trên bài viết |
| `comments` | Icon Bình luận (`325`) | Tổng số bình luận (cả bình luận gốc và trả lời) |
| `shares` | Icon Chia sẻ (`9`) | Tổng số lượt chia sẻ bài viết |
| `reach` | Dùng trong thống kê / AI | Lượt tiếp cận duy nhất (Graph API) hoặc lượt xem video/reel |
| `linkClicks` | Dùng trong chẩn đoán CTR Link | Số lượt nhấn vào link (khi có Graph API `post_clicks_by_type`) |
| `fetchedAt` | Thời điểm cập nhật | Chuỗi thời gian ISO-8601 lúc quét thành công gần nhất |
| `source` | Nguồn quét | `"graph_api"` \| `"public"` \| `"scanner_chrome"` |

### 6.2. Nhóm dữ liệu chuyên sâu lưu ngầm cho AI phân tích (`metrics.insights`)

Được trích xuất bởi `extractDeepRelayInsights` (từ Relay JSON) hoặc từ Graph API và lưu trong `post.json -> metrics.insights`:

| Trường (`metrics.insights`) | Cách lấy / Công thức tính | Giá trị sử dụng cho Giám đốc Marketing AI |
| :--- | :--- | :--- |
| `reactionBreakdown` | Tách riêng 7 cảm xúc (`like`, `love`, `care`, `haha`, `wow`, `sad`, `angry`) qua Graph API hoặc bảng mã `RELAY_REACTION_ID_MAP` trong `top_reactions.edges` | Phân biệt bài gây thiện cảm sâu (`love` + `care` cao), bài hài hước (`haha`), hay bài gây tranh cãi/phẫn nộ (`angry`, `sad`) |
| `fbPublishedAt` | Đọc `"creation_time":<epoch>` trong khối story/feedback của Facebook (hoặc `created_time` từ Graph API) | Xác định chính xác giờ bài thực sự lên sóng trên Facebook |
| `ageHoursAtScan` | `(thời_điểm_quét - fbPublishedAt)` quy đổi ra giờ (làm tròn 1 chữ số thập phân) | Biết bài vừa đăng `2.5 giờ` hay đã đăng `48 giờ` |
| `reactionsPerHour` | `reactions / max(0.25, ageHoursAtScan)` | Đo **gia tốc tương tác (Velocity)** — phát hiện bài mới đăng đang nổ đề xuất hay bài gắn link bị bóp tương tác ngay từ giờ đầu |
| `commentsPerHour` | `comments / max(0.25, ageHoursAtScan)` | Đo tốc độ thảo luận thực tế mỗi giờ |
| `commentToReactionPct` | `(comments / reactions) * 100` | Đánh giá độ sắc bén của câu hỏi thảo luận / thẻ *BE HONEST* |
| `shareToReactionPct` | `(shares / reactions) * 100` | Đánh giá sức lan tỏa tự nhiên ra ngoài tệp fan sẵn có |
| `fbAttachmentType` | Dò `__typename` của attachment (`photo`, `multi_photo`, `video`, `colored_text`, `link_card`, `unknown`) | Đối chiếu hiệu quả thực tế giữa Ảnh đơn, Ghép nhiều ảnh, Video/Reel, Chữ nền màu và Thẻ Link |
| `sampleComments` | Bóc tối đa `5` bình luận thực của fan (tự động lọc bỏ comment seeding của Page có chứa `@followers` hoặc `Read more:`) | Giúp AI đọc được ngôn ngữ, cảm xúc, câu hỏi thật của tệp fan Mỹ để gợi ý chủ đề bài tiếp theo hoặc thả thêm link bắt sóng (Free Traffic Hijack) |
| `impressions`, `engagedUsers`, `photoViews`, `otherClicks`, `negativeFeedback` | Từ Graph API Insights (nếu Page gắn token) | Đo tỷ lệ CTR thực tế sang Blog và cảnh báo sớm nếu bài bị ẩn/báo xấu (`negativeFeedback`) |

**Bảng mã định danh 7 cảm xúc trong Relay JSON của Facebook (`RELAY_REACTION_ID_MAP`)**:
- `1635855486666999` → `like` (Thích)
- `1678524932434102` → `love` (Yêu thích)
- `613557422527858` → `care` (Thương thương)
- `115940658764963` → `haha` (Haha)
- `478547315650144` → `wow` (Wow)
- `908563459236466` → `sad` (Buồn)
- `444813342392137` → `angry` (Phẫn nộ)

> **Cơ chế Hợp nhất Bảo toàn (`mergePostMetricsInsights`)**: Khi quét lại một bài viết, nếu lần quét trước đã có dữ liệu sâu (ví dụ `reach`, `linkClicks` từ Graph API) mà lần quét nhanh sau chạy qua HTTP Public không trả về hai trường đó, hệ thống tự động giữ lại giá trị `> 0` đã có thay vì ghi đè về `0`.

---

## 7. Cơ chế Tự động Quét Người theo dõi & "Talking About This" của Fanpage

Bên cạnh việc quét từng bài viết, hàm `fetchFacebookPageFollowers` cho phép lấy số **Người theo dõi (`followersCount`)** và chỉ số độ nóng đề xuất **"Đang bàn luận về trang này" (`talkingAboutCount`)** mà **không bắt buộc người dùng phải nhập link Fanpage thủ công**.

### Thứ tự tự động suy luận URL trang chủ Fanpage:
1. **Graph API (`/me?fields=id,followers_count,fan_count,talking_about_count,link`)**: Nếu Page có cấu hình Graph Access Token.
2. **URL truyền trực tiếp hoặc URL đã cache**: Đọc từ `facebookPageUrl` lưu sẵn trong `page.json`.
3. **Tự suy ngược Page ID từ chính Link bài viết đã dán (`samplePostUrls`)**:
   - Đọc tham số `id=<page_id>` trên URL bài viết, hoặc tải nhẹ HTML của bài viết mới nhất để trích xuất `"owning_profile":{"__typename":"Page","id":"<page_id>"}` / thẻ `og:url`.
   - Tự động dựng thành đường dẫn chuẩn `https://www.facebook.com/profile.php?id=<page_id>`.
4. **Dựng từ `@username`** trong thông tin nhận diện Page (`branding/page_info.txt`).

Sau khi xác định được URL Fanpage, hệ thống cũng chạy qua **Tầng HTTP Public Fetch → Tầng Chrome Headless `_fb_public_scanner`** (`parseFacebookPageFollowersPayload`), tính toán biến động tăng/giảm `followersDelta` so với lần quét trước và lưu vào `page.json`.

> Đặc biệt: Khi người dùng chạy **Quét hàng loạt bài viết**, nếu có ít nhất 1 bài cập nhật thành công (`updatedCount > 0`), hệ thống sẽ **tự động quét cập nhật luôn Follow & Talking About This** của Fanpage ở hậu trường.

---

## 8. Các Chế độ Quét & Hệ thống API Endpoint

Base prefix của phân hệ: `/api/facebook-pages`

| Chức năng | Phương thức & Endpoint | Tham số Body chính | Tác vụ thực hiện |
| :--- | :--- | :--- | :--- |
| **Quét 1 bài lẻ** | `POST /api/facebook-pages/:id/posts/:postId/fetch-metrics` | `{ postUrl?: string }` | Chuẩn hóa link, quét 3 tầng, lưu `postUrl` + `metrics` (kèm `insights`) vào `posts/<postFolder>/post.json` và đồng bộ `_strategy_snapshot.md`. |
| **Quét hàng loạt bài trên Page** | `POST /api/facebook-pages/:id/pages/:pageFolder/posts/fetch-metrics` | `{ range?: "3d" \| "5d" \| "7d" \| "14d" \| "30d" \| "all", onlyUnscanned?: boolean, postFolders?: string[], urlOverrides?: Record<string, string> }` | Lọc các bài có link theo khung ngày (`3d`, `5d`, `7d`, `14d`, `30d`, `all`) hoặc danh sách bài chỉ định; quét tuần tự từng bài, tự cập nhật Follow Page và xuất báo cáo `{ updatedCount, failedCount, skippedCount, matchedCount }`. |
| **Quét Follow & Talking About This** | `POST /api/facebook-pages/:id/pages/:pageFolder/fetch-followers` | `{ pageUrl?: string }` | Tự động dò URL Page (hoặc dùng `pageUrl`), quét `followersCount` + `talkingAboutCount`, tính `followersDelta` và lưu vào `page.json`. |
| **Chạy Giám đốc Marketing AI** *(Tách biệt với bước Quét)* | `POST /api/facebook-pages/:id/pages/:pageFolder/ai-marketing-plan` | *(Không cần body)* | Đọc toàn bộ `post.json` (`metrics` + `metrics.insights`) và `page.json` đã quét để chẩn đoán sức khỏe Page, tỷ lệ chuyển đổi Link Blog và sinh kế hoạch 3 bài tiếp theo vào `_ai_marketing_plan.json`. |

---

## 9. Cấu trúc Lưu trữ Thực tế trên Ổ cứng & Mã nguồn Liên quan

### 9.1. Các file dữ liệu lưu trong thư mục Page (`D:\SEO FACEBOOK\pages\<Ten_Page>\`)
- `page.json`: Lưu `followersCount`, `talkingAboutCount`, `followersDelta`, `followersFetchedAt`, `facebookPageUrl`.
- `posts\<001_...>\post.json`: Lưu `postUrl`, `status`, `scheduledAt`, `postedAt`, `metrics` (gồm các chỉ số hiển thị và đối tượng `insights` chuyên sâu).
- `_strategy_snapshot.md`: Bản tóm tắt nhanh các mốc mở khóa Link (`Mốc 1 / Mốc 2 / Mốc 3` theo ngưỡng bài `≥ 500` lượt thích tích lũy trong `3–7` ngày) được đồng bộ tự động sau mỗi lần quét.
- `_ai_marketing_plan.json`: Kết quả phân tích và kịch bản 3 bài từ Giám đốc Marketing AI (chỉ cập nhật khi người dùng bấm nút **Phân tích AI**).

### 9.2. Các file dữ liệu hệ thống trong thư mục App Data
- `<AppDataDir>/facebook-page-tokens.json`: Lưu Page Access Token đã mã hóa `AES-256-GCM` (nếu sử dụng Tầng 1 Graph API).
- `<AppDataDir>/_fb_public_scanner/`: Thư mục profile Chrome Headless rỗng, cách ly hoàn toàn với thư mục `<AppDataDir>/facebook-via-profiles/<viaId>/`.

### 9.3. Bản đồ File Mã nguồn Chính
- Bộ máy quét & bóc tách 3 tầng: `src/features/facebook-pages/server/services/facebookPostMetricsFetcher.ts`
- Trình duyệt Chrome Headless cách ly (`evaluateUrlInIsolatedPublicBrowser`): `src/features/facebook-pages/server/services/facebookBrowserService.ts`
- Điều phối lưu trữ `post.json`, `page.json` & quét hàng loạt: `src/features/facebook-pages/server/services/facebookViaService.ts`
- Định nghĩa hằng số HTTP Header, biểu thức CDP & Endpoint: `src/constants/facebookVia.ts`
- Định nghĩa kiểu dữ liệu (`FacebookPostMetrics`, `FacebookPostMetricsInsights`): `src/types/facebookVia.ts`
- Định tuyến Express API: `src/features/facebook-pages/server/routes/facebookViaRoutes.ts`
