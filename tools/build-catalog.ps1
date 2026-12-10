param([string]$Src, [string]$OutJs, [string]$ImgDir, [switch]$SkipImages)
# Builds data/products.js from Hartech's product export.
# - Normalizes categories into 8 groups, fixes brand mistakes, cleans descriptions.
# - Downloads each product photo, accepts only real JPEG/PNG/WebP/GIF (by magic bytes),
#   re-encodes JPEG/PNG to max 800px JPEG (strips metadata) when possible.
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Web

$p = Get-Content $Src -Raw -Encoding UTF8 | ConvertFrom-Json

$brandNames = @{ acer="Acer"; apc="APC"; asus="ASUS"; adata="ADATA"; boya="BOYA"; bose="Bose"; dahua="Dahua"; ecoflow="EcoFlow"; hollyland="Hollyland"; huawei="Huawei"; insta360="Insta360"; jabra="Jabra"; jbl="JBL"; lenovo="Lenovo"; logitech="Logitech"; rapoo="Rapoo"; rode="RODE"; sandisk="SanDisk"; seagate="Seagate"; sennheiser="Sennheiser"; tapo="Tapo"; toshiba="Toshiba"; transcend="Transcend" }

function Get-Group($cat, $name, $brand) {
  $c = "$cat".ToLower(); $n = "$name".ToLower()
  if ($c -match 'cctv|dvr|xvr|nvr' -or ($c -eq 'cameras' -and $brand -eq 'dahua')) { return 'security' }
  if ($c -match 'router|network|mesh|wifi') { return 'networking' }
  if ($c -match 'laptop') { return 'computers' }
  if ($c -match 'ssd|hdd|hard drive|flash|microsd|memory card|nas') { return 'storage' }
  if ($c -match 'ups|avr|power supply|inverter|energy|optimizer') { return 'power' }
  if ($c -match 'microphone|intercom' -or $c -eq 'cameras') { return 'creator' }
  if ($c -match 'headset|headphone|earbud|speaker|soundbar') { return 'audio' }
  if ($c -match 'peripheral|webcam|clicker|charger') { return 'peripherals' }
  # Uncategorized: infer from name/brand
  if ($n -match 'xvr|nvr|cctv|camera|solar panel' -and $brand -in 'dahua','tapo') { return 'security' }
  if ($n -match 'laptop|thinkpad|expertbook|studiobook|chromebook|aspire|swift|predator') { return 'computers' }
  if ($n -match 'mouse|keyboard|webcam') { return 'peripherals' }
  if ($n -match 'deco|router|wi-fi|wifi') { return 'networking' }
  return $null
}

function Clean-Text($s) {
  if (-not $s) { return "" }
  $t = [System.Web.HttpUtility]::HtmlDecode([string]$s)
  $t = [System.Web.HttpUtility]::HtmlDecode($t)          # some fields are double-encoded
  $t = [regex]::Replace($t, '<[^>]+>', ' ')              # strip any markup
  $t = [regex]::Replace($t, '\s+', ' ').Trim()
  # Drop repeated sentences (several descriptions repeat themselves)
  $seen = @{}; $out = New-Object System.Collections.Generic.List[string]
  foreach ($sent in [regex]::Split($t, '(?<=[.!?])\s+')) {
    $k = ($sent.ToLower() -replace '[^a-z0-9]', '')
    if ($k -and -not $seen.ContainsKey($k)) { $seen[$k] = 1; $out.Add($sent) }
  }
  return ($out -join ' ')
}

# Descriptions: keep line structure ("## Heading", "• bullet"), drop the scraped "Related products" tail.
function Clean-Desc($s) {
  if (-not $s) { return "" }
  $t = [System.Web.HttpUtility]::HtmlDecode([System.Web.HttpUtility]::HtmlDecode([string]$s))
  $t = [regex]::Replace($t, '<[^>]+>', ' ')
  $t = $t -replace "`r`n?", "`n"
  $t = [regex]::Replace($t, '(?is)\n?##\s*Related products.*$', '')
  $lines = New-Object System.Collections.Generic.List[string]
  $seen = @{}
  foreach ($line in $t -split "`n") {
    $l = [regex]::Replace($line, '[ \t ]+', ' ').Trim()
    if (-not $l) { continue }
    $sents = New-Object System.Collections.Generic.List[string]
    foreach ($sent in [regex]::Split($l, '(?<=[.!?])\s+')) {
      $k = ($sent.ToLower() -replace '[^a-z0-9]', '')
      if (-not $k -or $k.Length -lt 4 -or -not $seen.ContainsKey($k)) { if ($k) { $seen[$k] = 1 }; $sents.Add($sent) }
    }
    if ($sents.Count) { $lines.Add(($sents -join ' ')) }
  }
  return ($lines -join "`n")
}

function Get-ImageKind([byte[]]$b) {
  if ($b.Length -lt 12) { return $null }
  if ($b[0] -eq 0xFF -and $b[1] -eq 0xD8 -and $b[2] -eq 0xFF) { return 'jpg' }
  if ($b[0] -eq 0x89 -and $b[1] -eq 0x50 -and $b[2] -eq 0x4E -and $b[3] -eq 0x47) { return 'png' }
  if ($b[0] -eq 0x47 -and $b[1] -eq 0x49 -and $b[2] -eq 0x46) { return 'gif' }
  if ([Text.Encoding]::ASCII.GetString($b, 0, 4) -eq 'RIFF' -and [Text.Encoding]::ASCII.GetString($b, 8, 4) -eq 'WEBP') { return 'webp' }
  return $null
}

$edge = @("C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe","C:\Program Files\Microsoft\Edge\Application\msedge.exe") | ? { Test-Path $_ } | Select -First 1
$svgWork = Join-Path $env:TEMP "ht-svg-render"
New-Item -ItemType Directory -Force $svgWork | Out-Null
$svgCache = @{}

# Rasterize an SVG by loading it as an <img> in headless Edge (image context: scripts never run).
function Render-Svg($url, $id) {
  if ($svgCache.ContainsKey($url)) { return ,$svgCache[$url] }
  $svgPath = Join-Path $svgWork "$id.svg"
  & curl.exe -sL --max-time 40 --max-filesize 8000000 -A "Mozilla/5.0" -o $svgPath $url 2>$null
  if (-not (Test-Path $svgPath)) { return $null }
  $head = [IO.File]::ReadAllText($svgPath)
  if ($head -notmatch '^\s*(<\?xml[^>]*>\s*)?<svg') { return $null }
  $html = Join-Path $svgWork "$id.html"
  "<!DOCTYPE html><html><body style='margin:0;background:#fff'><img src='$id.svg' width='800' height='800' style='display:block;object-fit:contain'></body></html>" | Out-File -Encoding utf8 $html
  $png = Join-Path $svgWork "$id.png"
  Start-Process $edge -ArgumentList @("--headless=new","--disable-gpu","--hide-scrollbars","--window-size=800,800","--user-data-dir=$svgWork\profile","--virtual-time-budget=4000","--screenshot=$png","file:///$($html -replace '\\','/')") -Wait -WindowStyle Hidden
  if (-not (Test-Path $png)) { return $null }
  $bytes = [IO.File]::ReadAllBytes($png)
  $svgCache[$url] = $bytes
  return ,$bytes
}

function Save-Image($url, $id) {
  foreach ($ext in "jpg","webp") {
    if (Test-Path (Join-Path $ImgDir "$id.$ext")) { return "assets/products/$id.$ext" }   # cached from a previous run
  }
  $tmp = Join-Path $env:TEMP "ht-img-$id.bin"
  if ($url -match '\.svg(\?|$)') {
    $rendered = Render-Svg $url $id
    if (-not $rendered) { return $null }
    [IO.File]::WriteAllBytes($tmp, $rendered)
  } else {
    & curl.exe -sL --max-time 25 --max-filesize 8000000 -A "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" -o $tmp $url 2>$null
  }
  if (-not (Test-Path $tmp)) { return $null }
  $bytes = [IO.File]::ReadAllBytes($tmp)
  $kind = Get-ImageKind $bytes
  if (-not $kind) { Remove-Item $tmp -Force; return $null }
  $outName = "$id.jpg"
  $outPath = Join-Path $ImgDir $outName
  try {
    $ms = New-Object IO.MemoryStream(,$bytes)
    $img = [System.Drawing.Image]::FromStream($ms)
    $scale = [Math]::Min(1.0, 800.0 / [Math]::Max($img.Width, $img.Height))
    $w = [int]($img.Width * $scale); $h = [int]($img.Height * $scale)
    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::White)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($img, 0, 0, $w, $h)
    $enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | ? { $_.MimeType -eq 'image/jpeg' }
    $ep = New-Object System.Drawing.Imaging.EncoderParameters 1
    $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]84)
    $bmp.Save($outPath, $enc, $ep)
    $g.Dispose(); $bmp.Dispose(); $img.Dispose(); $ms.Dispose()
  } catch {
    if ($kind -eq 'webp') {   # System.Drawing can't decode WebP here; keep the verified original
      $outName = "$id.webp"; [IO.File]::WriteAllBytes((Join-Path $ImgDir $outName), $bytes)
    } else { Remove-Item $tmp -Force; return $null }
  }
  Remove-Item $tmp -Force
  return "assets/products/$outName"
}

New-Item -ItemType Directory -Force $ImgDir | Out-Null
$items = New-Object System.Collections.Generic.List[object]
$unmapped = @(); $noImg = @(); $dupes = @(); $seenNames = @{}
$i = 0
# Process correctly-branded entries first so duplicates drop the mis-branded copy.
$ordered = @($p | Sort-Object { if ($_.name -match '^\s*lenovo' -and "$($_.brand)".ToLower() -ne 'lenovo') { 1 } else { 0 } }, { [int]$_.id })
foreach ($x in $ordered) {
  $i++
  if ($x.status -ne 'active') { continue }
  $nameKey = ("$($x.name)".ToLower() -replace '[^a-z0-9]', '')
  if ($seenNames.ContainsKey($nameKey)) { $dupes += "$($x.id) | $($x.brand) | $($x.name)"; continue }
  $seenNames[$nameKey] = 1
  $brand = "$($x.brand)".ToLower()
  if ($x.name -match '^\s*lenovo' -and $brand -ne 'lenovo') { $brand = 'lenovo' }   # data fix
  $grp = Get-Group $x.category $x.name $brand
  if (-not $grp) { $unmapped += "$brand | $($x.name)"; $grp = 'peripherals' }
  $price = $null
  if ($x.price -and [double]$x.price -gt 0) { $price = [double]$x.price }
  $specs = @()
  foreach ($s in $x.specs) {
    $k = (Clean-Text $s.key) -replace '-', ' '
    $specs += ,@($k, (Clean-Text $s.value))
  }
  $img = $null
  if (-not $SkipImages -and $x.image_url) {
    $img = Save-Image $x.image_url $x.id
    if (-not $img) { $noImg += "$($x.id) | $($x.image_url)" }
  }
  Write-Progress -Activity "Building catalog" -Status "$i / $($p.Count)" -PercentComplete ($i * 100 / $p.Count)
  $items.Add([ordered]@{
    id = [int]$x.id
    slug = ($x.slug -replace '[^a-z0-9-]', '')
    name = (Clean-Text $x.name)
    brand = $brand
    brandName = $(if ($brandNames.ContainsKey($brand)) { $brandNames[$brand] } else { $brand })
    cat = $grp
    type = (Clean-Text $x.category)
    sku = (Clean-Text $x.sku)
    price = $price
    desc = (Clean-Desc $x.description)
    specs = $specs
    img = $img
  })
}

$json = ConvertTo-Json -InputObject $items.ToArray() -Depth 6 -Compress
$header = "/* Generated from Hartech's product list by build-catalog.ps1. Edit the source data, then regenerate. */`n"
[IO.File]::WriteAllText($OutJs, $header + "window.HARTECH_PRODUCTS = " + $json + ";`n", (New-Object Text.UTF8Encoding $false))

"products: $($items.Count)"
$items | Group-Object { $_.cat } | % { "  $($_.Name): $($_.Count)" }
"duplicates skipped: $($dupes.Count)"; $dupes
"unmapped -> peripherals: $($unmapped.Count)"; $unmapped
"no image: $($noImg.Count)"; $noImg
