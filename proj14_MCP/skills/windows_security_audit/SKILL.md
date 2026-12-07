---
name: windows_security_audit
description: Danh gia toan dien tu the bao mat may tinh Windows (Defender, UAC, SMBv1, RDP, HotFix, cong TCP mo ra ngoai).
servers: security_net, pc
---

# Quy trinh Kiem toan bao mat Windows

1. Goi dong thoi:
   - `sec_windows_defender_status`
   - `sec_windows_uac_status`
   - `sec_windows_smb_status`
   - `sec_windows_rdp_status`
   - `sec_windows_check_auto_updates(limit=5)`
   - `sec_windows_check_listening_non_localhost`
2. Neu co cong DB (3306, 5432, 6379) mo ra `0.0.0.0`, canh bao ro rang va goi y kiem tra Firewall.
3. Trinh bay thanh 3 phan: Trang thai cot loi, Ban va gan nhat, Phan loai cong & Khuyen nghi.
