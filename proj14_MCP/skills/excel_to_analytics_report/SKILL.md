---
name: excel_to_analytics_report
description: Phan tich chuyen sau file Excel/CSV (profile, thong ke mo ta, outliers, groupby), ve bieu do SVG va xuat bao cao Markdown.
servers: excel, data_analytics
---

# Quy trinh Phan tich Excel/CSV -> Bao cao

1. Goi `da_profile_dataset` va `da_describe_numeric` cho file du lieu.
2. Goi `da_missing_values_report` va `da_detect_duplicates` de kiem tra chat luong du lieu.
3. Goi `da_groupby_aggregate` cho cot phan loai chinh va cot gia tri chinh.
4. Goi `da_generate_bar_chart_svg` de ve bieu do cot SVG.
5. Goi `da_export_markdown_report` de xuat bao cao tong hop ra file `.md`.
6. Tom tat cac phat hien quan trong nhat va duong dan 2 file da xuat.
