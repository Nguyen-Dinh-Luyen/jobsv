# Khởi động ML service (cổng 8000)
# Dùng: .\start-ml.ps1   (thêm -Reload khi đang sửa code)
param([switch]$Reload)

$root = $PSScriptRoot
Set-Location $root

# Đưa thư mục tạm và cache vào thư mục dự án để không ghi vào ổ C: (đang gần đầy)
$tmp = Join-Path $root "tmp"
$pipCache = Join-Path $root ".pip_cache"
$hfCache = Join-Path $root ".hf_cache"
New-Item -ItemType Directory -Force $tmp, $pipCache, $hfCache | Out-Null
$env:TEMP = $tmp
$env:TMP = $tmp
$env:PIP_CACHE_DIR = $pipCache
$env:HF_HOME = $hfCache
$env:PYTHONUTF8 = "1"

# Cổng 8000 đang bị chiếm thì báo rõ thay vì để uvicorn lỗi 10048
$busy = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
if ($busy) {
    $procId = $busy[0].OwningProcess
    $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId=$procId").CommandLine
    Write-Host "Cổng 8000 đang được dùng bởi PID ${procId}: $cmd" -ForegroundColor Yellow
    Write-Host "Tắt tiến trình đó rồi chạy lại (Stop-Process -Id $procId)." -ForegroundColor Yellow
    exit 1
}

$python = Join-Path $root ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) {
    Write-Host "Không thấy $python. Cần tạo lại .venv." -ForegroundColor Red
    exit 1
}

$uvicornArgs = @("-m", "uvicorn", "app.main:app", "--port", "8000")
if ($Reload) { $uvicornArgs += "--reload" }

Write-Host "ML service: http://localhost:8000/docs" -ForegroundColor Green
& $python @uvicornArgs
