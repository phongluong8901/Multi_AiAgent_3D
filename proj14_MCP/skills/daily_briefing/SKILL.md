---
name: daily_briefing
description: Tong hop bao cao dau ngay gom Gmail chua doc, lich Google Calendar hom nay, cong viec Google Tasks va thoi tiet hien tai.
servers: google_workspace, research
---

# Quy trinh Bao cao dau ngay (Daily Briefing)

1. Goi `get_gmail_stats` va `search_gmail(query="is:unread", max_results=5)` de tom tat cac email chua doc quan trong.
2. Goi `get_today_schedule` de liet ke toan bo lich hop/su kien trong ngay hom nay.
3. Goi `list_tasks(show_completed=False, max_results=15)` de xem cac dau viec can lam.
4. Goi `res_weather_current(city_name="Hanoi")` (hoac thanh pho nguoi dung chi dinh) de xem thoi tiet hom nay.
5. Trinh bay thanh 4 muc ngan gon, ro rang, khong dung emoji. Muc nao khong lay duoc du lieu thi ghi ro "Chua co du lieu / Loi ket noi", tuyet doi khong tao du lieu gia.
