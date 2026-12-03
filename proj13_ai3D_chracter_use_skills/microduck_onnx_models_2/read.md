# --- get tu huggingface
https://huggingface.co/pollen-robotics/microduck-policies/tree/main

# Cài tool
pip install huggingface_hub

# Tải official
hf download pollen-robotics/microduck-policies --local-dir policies/official

# Tải các bản community
hf download HannesVonEssen/microduck-running --local-dir policies/running
hf download zhoumiaosen/microduck-straight-running --local-dir policies/straight-running
hf download Nupr-Haokun/microduck-step-up --local-dir policies/step-up
hf download RemiFabre/microduck-static-grasp --local-dir policies/static-grasp

# --- check
Get-ChildItem -Path .\policies -Recurse -File -Include *.pt,*.pth,*.mp4,*tfevents* | Remove-Item -Force

# --- xoa k lien qua
# 1. Xóa toàn bộ thư mục .cache của Hugging Face
Get-ChildItem -Path .\policies -Recurse -Directory -Force -Filter ".cache" | Remove-Item -Recurse -Force

# 2. Xóa các file nặng/không cần thiết
Get-ChildItem -Path .\policies -Recurse -File -Force -Include *.pt,*.mp4,*.gitattributes,*.gitignore,*.png | Remove-Item -Force

# 3. In ra toàn bộ file sạch còn lại (để xem 16 file .onnx và các file config/script đi kèm)
Get-ChildItem -Path .\policies -Recurse -File | Select-Object FullName, @{Name="KB";Expression={[math]::Round($_.Length/1KB,1)}} | Format-Table -AutoSize

--- 
# 1. Xóa các thư mục eval, legacy, lineage, train* không cần thiết
Get-ChildItem -Path .\policies -Recurse -Directory | Where-Object { $_.Name -match '^(eval|legacy|lineage|train)' } | Remove-Item -Recurse -Force

# 2. Xóa các file phụ không cần khi chạy app
Get-ChildItem -Path .\policies -Recurse -File | Where-Object { $_.Name -match '^(SHA256SUMS|LICENSE|NOTICE)' } | Remove-Item -Force

# 3. Xem danh sách sạch cuối cùng (đường dẫn tương đối)
Get-ChildItem -Path .\policies -Recurse -File | ForEach-Object {
    [PSCustomObject]@{
        File = $_.FullName.Replace((Get-Location).Path + "\policies\", "")
        KB   = [math]::Round($_.Length / 1KB, 1)
    }
} | Format-Table -AutoSize

# --- tach ra chung folder
# Tạo 2 thư mục sạch: models (chỉ chứa .onnx) và configs (chứa json cấu hình)
New-Item -ItemType Directory -Force -Path .\models, .\configs | Out-Null

# 1. Gom toàn bộ .onnx từ official
Copy-Item .\policies\official\*.onnx .\models\

# 2. Gom các bản community và đổi tên từ policy.onnx theo tên kỹ năng
Copy-Item .\policies\running\policy.onnx          .\models\running.onnx
Copy-Item .\policies\static-grasp\policy.onnx     .\models\static_grasp.onnx
Copy-Item .\policies\step-up\policy.onnx          .\models\step_up.onnx
Copy-Item .\policies\straight-running\policy.onnx .\models\straight_running.onnx

# 3. Gom các file manifest/config vào configs để tra obs/action khi code
Copy-Item .\policies\official\manifest.json       .\configs\official_manifest.json
Copy-Item .\policies\running\manifest.json        .\configs\running_manifest.json
Copy-Item .\policies\running\config.json          .\configs\running_config.json
Copy-Item .\policies\static-grasp\manifest.json   .\configs\static_grasp_manifest.json
Copy-Item .\policies\step-up\manifest.json        .\configs\step_up_manifest.json
Copy-Item .\policies\straight-running\recipe.json .\configs\straight_running_recipe.json

# 4. Xóa thư mục policies cũ
Remove-Item -Recurse -Force .\policies

# 5. Kiểm tra lại thư mục models
Get-ChildItem .\models | Select-Object Name, @{Name="KB";Expression={[math]::Round($_.Length/1KB,1)}} | Format-Table -AutoSize


# --- lay them tu nguon khac
1. Nên lấy ngay (chạy trực tiếp trên sàn phẳng, hợp Desktop Mate)RepoKỹ năngĐánh giá cho Desktop MateHannesVonEssen/microduck-backwards-scootĐi lùiRất nên lấy - thêm động tác né/lùi khi chuột lại gần.xinhuagu/my-microduck-journal (GitHub)velstand_default, velstand_fast, sideroll (lộn ngang)Rất nên lấy - có thêm trò lộn ngang và đi nhanh rất vui.witcheer/microduck-standupĐứng dậy từ sànNên lấy - dự phòng/so sánh với alpha_stand.onnx khi thả vịt rơi xuống.craigm26/microduck-duckbatch-b002-128x128Mạng siêu nhẹ (128x128)Nên lấy - nhẹ CPU hơn nữa nếu chạy nhiều con cùng lúc.azukiq/microduck-quack-to-the-future-checkpoint-2150Chạy nước rút 2mLấy thử - lưu ý kiểm tra xem repo có sẵn .onnx hay chỉ có .pt.

---
# Tạo thư mục tạm
New-Item -ItemType Directory -Force -Path .\_tmp, .\models, .\configs | Out-Null

# 1. Tải 4 repo từ Hugging Face
hf download HannesVonEssen/microduck-backwards-scoot --local-dir _tmp/backwards_scoot
hf download witcheer/microduck-standup --local-dir _tmp/standup_community
hf download craigm26/microduck-duckbatch-b002-128x128 --local-dir _tmp/duckbatch_128
hf download azukiq/microduck-quack-to-the-future-checkpoint-2150 --local-dir _tmp/sprint_2m

# 2. Tự động tải các file .onnx / .json từ GitHub Releases (xinhuagu/my-microduck-journal)
New-Item -ItemType Directory -Force -Path .\_tmp\xinhuagu | Out-Null
try {
    $releases = Invoke-RestMethod -Uri "https://api.github.com/repos/xinhuagu/my-microduck-journal/releases"
    foreach ($rel in $releases) {
        foreach ($asset in $rel.assets) {
            if ($asset.name -match '\.(onnx|json)$') {
                $dest = ".\_tmp\xinhuagu\$($asset.name)"
                Write-Host "Dang tai GitHub asset: $($asset.name)"
                Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $dest
            }
        }
    }
} catch {
    Write-Warning "Khong tu tai duoc tu GitHub API. Ban tai thu cong tai: https://github.com/xinhuagu/my-microduck-journal/releases"
}

# 3. Gom .onnx và .json cấu hình (bỏ qua .cache, eval, legacy, lineage)
Get-ChildItem -Path .\_tmp -Directory | ForEach-Object {
    $tag = $_.Name
    $files = Get-ChildItem -Path $_.FullName -Recurse -File | Where-Object {
        $_.FullName -notmatch '\\(\.cache|eval|legacy|lineage|train)\\'
    }

    $onnxList = $files | Where-Object { $_.Extension -eq ".onnx" }
    if ($onnxList.Count -eq 0) {
        Write-Warning "Repo [$tag] khong co san file .onnx (co the chi co .pt)"
    }
    foreach ($f in $onnxList) {
        $outName = if ($f.Name -eq "policy.onnx") { "$tag.onnx" } else { "${tag}_$($f.Name)" }
        Copy-Item $f.FullName ".\models\$outName" -Force
    }

    $jsonList = $files | Where-Object { $_.Extension -eq ".json" }
    foreach ($f in $jsonList) {
        Copy-Item $f.FullName ".\configs\${tag}_$($f.Name)" -Force
    }
}

# 4. Xóa sạch thư mục tạm và in danh sách models cuối cùng
Remove-Item -Recurse -Force .\_tmp
Get-ChildItem .\models | Sort-Object Name | Select-Object Name, @{Name="KB";Expression={[math]::Round($_.Length/1KB,1)}} | Format-Table -AutoSize
