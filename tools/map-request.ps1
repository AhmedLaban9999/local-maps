# Domty maps: ask for a map in Arabic, then build and publish it.
# Opened by "اطلب خريطة.bat". All the work is done by scripts/request_map.py.
# Saved as UTF-8 with BOM so Windows PowerShell 5.1 reads the Arabic text correctly.

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$Root = Split-Path -Parent $PSScriptRoot
$Script = Join-Path $Root 'scripts\request_map.py'
$Python = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $Python) { $Python = (Get-Command py -ErrorAction SilentlyContinue).Source }

$Blue = [Drawing.Color]::FromArgb(0, 57, 165)
$Navy = [Drawing.Color]::FromArgb(6, 49, 132)
$Sky = [Drawing.Color]::FromArgb(0, 174, 239)
$Ink = [Drawing.Color]::FromArgb(20, 33, 61)
$Muted = [Drawing.Color]::FromArgb(90, 102, 128)
$Bg = [Drawing.Color]::FromArgb(242, 245, 251)
$Red = [Drawing.Color]::FromArgb(200, 40, 40)
$Green = [Drawing.Color]::FromArgb(14, 122, 72)
$Rtl = [Windows.Forms.MessageBoxOptions]::RtlReading -bor [Windows.Forms.MessageBoxOptions]::RightAlign

function New-Font([float]$size, [Drawing.FontStyle]$style = 'Regular') { New-Object Drawing.Font('Segoe UI', $size, $style) }

# ── window ──────────────────────────────────────────────────────────────────
$form = New-Object Windows.Forms.Form
$form.Text = 'خرائط دومتي — طلب خريطة'
$form.RightToLeft = 'Yes'
$form.RightToLeftLayout = $true
$form.ClientSize = New-Object Drawing.Size(760, 740)
$form.MinimumSize = New-Object Drawing.Size(700, 680)
$form.StartPosition = 'CenterScreen'
$form.BackColor = $Bg
$form.Font = New-Font 11
$ico = Join-Path $Root 'src\app\favicon.ico'
if (Test-Path $ico) { $form.Icon = New-Object Drawing.Icon($ico) }

# header: Domty blue bar with the logo
$header = New-Object Windows.Forms.Panel
$header.Dock = 'Top'
$header.Height = 78
$header.BackColor = $Blue
$form.Controls.Add($header)

$logoPath = Join-Path $Root 'public\brand\domty-white.png'
if (Test-Path $logoPath) {
  $logo = New-Object Windows.Forms.PictureBox
  $logo.Image = [Drawing.Image]::FromFile($logoPath)
  $logo.SizeMode = 'Zoom'
  $logo.Size = New-Object Drawing.Size(150, 46)
  $logo.Location = New-Object Drawing.Point(24, 16)
  $logo.BackColor = $Blue
  $header.Controls.Add($logo)
}
$title = New-Object Windows.Forms.Label
$title.Text = 'طلب خريطة جديدة'
$title.ForeColor = 'White'
$title.Font = New-Font 15 'Bold'
$title.AutoSize = $true
$title.Location = New-Object Drawing.Point(200, 24)
$header.Controls.Add($title)

# request box
$ask = New-Object Windows.Forms.Label
$ask.Text = 'اكتب الخريطة اللي عايزها (الفرع أو القطاع + المنتج):'
$ask.Font = New-Font 11.5 'Bold'
$ask.ForeColor = $Ink
$ask.AutoSize = $true
$ask.Location = New-Object Drawing.Point(24, 96)
$form.Controls.Add($ask)

$txt = New-Object Windows.Forms.TextBox
$txt.Font = New-Font 15
$txt.Location = New-Object Drawing.Point(24, 128)
$txt.Width = 712
$txt.Anchor = 'Top, Left, Right'
$txt.RightToLeft = 'Yes'
$form.Controls.Add($txt)

$hint = New-Object Windows.Forms.Label
$hint.Text = 'مثلاً:  الخصوص مخبوزات  ·  المنصورة تترباك  ·  الدلتا مخبوزات  ·  الصعيد تترباك  ·  المنصورة وطنطا فريش  ·  كل الفروع مخبوزات'
$hint.ForeColor = $Muted
$hint.Font = New-Font 9.5
$hint.AutoSize = $false
$hint.Size = New-Object Drawing.Size(712, 40)
$hint.Location = New-Object Drawing.Point(24, 172)
$hint.Anchor = 'Top, Left, Right'
$form.Controls.Add($hint)

# optional: one layer from another geodatabase
$srcBox = New-Object Windows.Forms.GroupBox
$srcBox.Text = 'من قاعدة بيانات تانية (اختياري، سيبه فاضي للقاعدة الأساسية)'
$srcBox.ForeColor = $Ink
$srcBox.Font = New-Font 10 'Bold'
$srcBox.Location = New-Object Drawing.Point(24, 214)
$srcBox.Size = New-Object Drawing.Size(712, 112)
$srcBox.Anchor = 'Top, Left, Right'
$srcBox.RightToLeft = 'Yes'
$form.Controls.Add($srcBox)

$lblGdb = New-Object Windows.Forms.Label
$lblGdb.Text = 'مسار قاعدة البيانات:'
$lblGdb.Font = New-Font 10
$lblGdb.AutoSize = $true
$lblGdb.Location = New-Object Drawing.Point(14, 34)
$srcBox.Controls.Add($lblGdb)

$txtGdb = New-Object Windows.Forms.TextBox
$txtGdb.Font = New-Font 10.5
$txtGdb.Location = New-Object Drawing.Point(150, 30)
$txtGdb.Width = 440
$txtGdb.Anchor = 'Top, Left, Right'
$txtGdb.RightToLeft = 'No'
$srcBox.Controls.Add($txtGdb)

$btnBrowse = New-Object Windows.Forms.Button
$btnBrowse.Text = 'اختار…'
$btnBrowse.Font = New-Font 10
$btnBrowse.Location = New-Object Drawing.Point(600, 28)
$btnBrowse.Size = New-Object Drawing.Size(98, 30)
$btnBrowse.Anchor = 'Top, Left'
$btnBrowse.FlatStyle = 'Flat'
$btnBrowse.BackColor = 'White'
$btnBrowse.ForeColor = $Blue
$srcBox.Controls.Add($btnBrowse)

$lblLayer = New-Object Windows.Forms.Label
$lblLayer.Text = 'اسم الطبقة:'
$lblLayer.Font = New-Font 10
$lblLayer.AutoSize = $true
$lblLayer.Location = New-Object Drawing.Point(14, 74)
$srcBox.Controls.Add($lblLayer)

$cmbLayer = New-Object Windows.Forms.ComboBox
$cmbLayer.Font = New-Font 10.5
$cmbLayer.Location = New-Object Drawing.Point(150, 70)
$cmbLayer.Width = 300
$cmbLayer.DropDownStyle = 'DropDown'
$cmbLayer.RightToLeft = 'No'
$srcBox.Controls.Add($cmbLayer)

$lblLayerHint = New-Object Windows.Forms.Label
$lblLayerHint.Text = 'والطلب فوق بيحدد اسم الخريطة والمنتج'
$lblLayerHint.Font = New-Font 9
$lblLayerHint.ForeColor = $Muted
$lblLayerHint.AutoSize = $true
$lblLayerHint.Location = New-Object Drawing.Point(462, 75)
$srcBox.Controls.Add($lblLayerHint)

function New-Button([string]$text, [int]$x, [int]$w, [bool]$primary) {
  $b = New-Object Windows.Forms.Button
  $b.Text = $text
  $b.Location = New-Object Drawing.Point($x, 340)
  $b.Size = New-Object Drawing.Size($w, 44)
  $b.FlatStyle = 'Flat'
  $b.Cursor = 'Hand'
  if ($primary) {
    $b.BackColor = $Blue; $b.ForeColor = 'White'; $b.Font = New-Font 12 'Bold'
    $b.FlatAppearance.BorderSize = 0
    $b.FlatAppearance.MouseOverBackColor = $Navy
  } else {
    $b.BackColor = 'White'; $b.ForeColor = $Blue; $b.Font = New-Font 10.5
    $b.FlatAppearance.BorderColor = [Drawing.Color]::FromArgb(211, 220, 236)
  }
  $form.Controls.Add($b)
  $b
}
$btnRun = New-Button 'اعمل الخريطة وارفعها' 24 220 $true
$btnCatalog = New-Button 'إيه المتاح؟' 256 130 $false
$btnList = New-Button 'الخرايط اللي على الموقع' 398 190 $false
$btnSite = New-Button 'افتح الموقع' 600 136 $false
$form.AcceptButton = $btnRun

# output
$out = New-Object Windows.Forms.RichTextBox
$out.Location = New-Object Drawing.Point(24, 400)
$out.Size = New-Object Drawing.Size(712, 300)
$out.Anchor = 'Top, Bottom, Left, Right'
$out.ReadOnly = $true
$out.BackColor = 'White'
$out.BorderStyle = 'None'
$out.RightToLeft = 'Yes'
$out.Font = New-Font 11
$out.DetectUrls = $true
$out.add_LinkClicked({ param($s, $e) Start-Process $e.LinkText })
$form.Controls.Add($out)

$status = New-Object Windows.Forms.Label
$status.Dock = 'Bottom'
$status.Height = 30
$status.Padding = New-Object Windows.Forms.Padding(24, 4, 24, 4)
$status.ForeColor = $Muted
$status.Font = New-Font 9.5
$status.Text = 'قاعدة البيانات بتتقري من نسخة مؤقتة بس، والأصل مش بيتلمس.'
$form.Controls.Add($status)

# ── helpers ─────────────────────────────────────────────────────────────────
$script:links = @()

function Write-Out([string]$line) {
  $color = $Ink
  $bold = $false
  if ($line.StartsWith('LINK ')) { $line = '   ' + $line.Substring(5); $script:links += $line.Trim(); $color = $Blue; $bold = $true }
  # ✔ / ✖ mark success / error lines; Segoe UI lacks those glyphs, so show colour instead
  elseif ($line.StartsWith('✔')) { $line = $line.Substring(1).TrimStart(); $color = $Green; $bold = $true }
  elseif ($line.StartsWith('✖')) { $line = $line.Substring(1).TrimStart(); $color = $Red; $bold = $true }
  elseif ($line.StartsWith('…')) { $color = $Muted }
  $out.SelectionStart = $out.TextLength
  $out.SelectionLength = 0
  $out.SelectionColor = $color
  $out.SelectionFont = if ($bold) { New-Font 11 'Bold' } else { New-Font 11 }
  $out.AppendText($line + "`n")
  $out.ScrollToCaret()
}

function Get-Source {
  # extra arguments when a layer from another geodatabase was given
  $gdb = $txtGdb.Text.Trim().Trim('"').TrimEnd('\')
  $layer = $cmbLayer.Text.Trim()
  if (-not $gdb -and -not $layer) { return @() }
  if (-not $gdb) { return $null }
  if (-not $layer) { return $null }
  return @('--gdb', $gdb, '--layer', $layer)
}

function Update-Layers {
  # fill the layer list from the chosen geodatabase
  $gdb = $txtGdb.Text.Trim().Trim('"').TrimEnd('\')
  if (-not $gdb -or $gdb -eq $script:loadedGdb) { return }
  $script:loadedGdb = $gdb
  $keep = $cmbLayer.Text
  $cmbLayer.Items.Clear()
  $script:layerNames = @()
  Set-Busy $true 'بقرا أسماء الطبقات…'
  $code = Invoke-Request @('layers', '--gdb', $gdb) $true
  Set-Busy $false ''
  if ($code -eq 0) {
    foreach ($n in $script:layerNames) { [void]$cmbLayer.Items.Add($n) }
    $cmbLayer.Text = $keep
    $status.Text = "لقيت $($script:layerNames.Count) طبقة. اختار واحدة أو اكتب اسمها."
    if (-not $keep) { $cmbLayer.DroppedDown = $true }
  } else {
    $script:loadedGdb = ''
    $status.Text = 'مقدرتش أقرا قاعدة البيانات دي. شوف الرسالة اللي تحت.'
  }
}

function Invoke-Request([string[]]$argv, [bool]$collect = $false) {
  if (-not $Python) { Write-Out '✖ Python مش متسطّب على الجهاز ده.'; return 1 }
  $psi = New-Object Diagnostics.ProcessStartInfo
  $psi.FileName = $Python
  $quoted = $argv | ForEach-Object { '"' + ($_ -replace '"', '\"') + '"' }
  $psi.Arguments = '-I "' + $Script + '" ' + ($quoted -join ' ')
  $psi.WorkingDirectory = $Root
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8
  $psi.StandardErrorEncoding = [Text.Encoding]::UTF8
  $p = [Diagnostics.Process]::Start($psi)
  $errTask = $p.StandardError.ReadToEndAsync()
  while ($true) {
    $t = $p.StandardOutput.ReadLineAsync()
    while (-not $t.IsCompleted) { [Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 40 }
    if ($null -eq $t.Result) { break }
    if ($collect -and $t.Result.StartsWith('LAYER ')) { $script:layerNames += $t.Result.Substring(6) }
    else { Write-Out $t.Result }
  }
  $p.WaitForExit()
  $err = $errTask.Result
  if ($err) { $err.Trim() -split "`n" | ForEach-Object { Write-Out ('✖ ' + $_) } }
  return $p.ExitCode
}

function Set-Busy([bool]$busy, [string]$msg) {
  foreach ($b in $btnRun, $btnCatalog, $btnList, $btnSite, $btnBrowse) { $b.Enabled = -not $busy }
  $txtGdb.ReadOnly = $busy
  $cmbLayer.Enabled = -not $busy
  $txt.ReadOnly = $busy
  $form.UseWaitCursor = $busy
  if ($msg) { $status.Text = $msg }
}

# ── actions ─────────────────────────────────────────────────────────────────
$btnRun.add_Click({
  $req = $txt.Text.Trim()
  if (-not $req) { $txt.Focus(); return }
  $src = Get-Source
  if ($null -eq $src) {
    $status.Text = 'لو هتاخد من قاعدة بيانات تانية، اكتب المسار واسم الطبقة الاتنين.'
    if ($txtGdb.Text.Trim()) { $cmbLayer.Focus() } else { $txtGdb.Focus() }
    return
  }
  $out.Clear()
  $script:links = @()

  # 1) show what will be made, and ask before publishing
  Set-Busy $true 'بفهم الطلب…'
  $code = Invoke-Request (@('plan', $req) + $src)
  Set-Busy $false ''
  if ($code -ne 0) { $status.Text = 'عدّل الطلب وجرّب تاني.'; return }
  $answer = [Windows.Forms.MessageBox]::Show($form, ($out.Text.Trim() + "`n`nأعمل الخريطة دي وأرفعها على الموقع؟"), 'تأكيد', 'YesNo', 'Question', 'Button1', $Rtl)
  if ($answer -ne 'Yes') { $status.Text = 'اتلغى.'; return }

  # 2) build, encrypt and publish
  $out.Clear()
  Set-Busy $true 'شغّال… ممكن ياخد دقيقتين، سيب الشباك مفتوح.'
  $code = Invoke-Request (@('run', $req) + $src)
  Set-Busy $false ''
  if ($code -eq 0 -and $script:links.Count -gt 0) {
    $status.Text = 'تمام! الخريطة اتنشرت. دوس على اللينك عشان تفتحها.'
    Start-Process $script:links[0]
  } else {
    $status.Text = 'محصلش رفع. شوف الرسالة اللي فوق.'
  }
})

$btnCatalog.add_Click({ $out.Clear(); Set-Busy $true ''; [void](Invoke-Request @('catalog')); Set-Busy $false 'دي كل الفروع والمنتجات اللي في قاعدة البيانات.' })
$btnList.add_Click({ $out.Clear(); Set-Busy $true ''; [void](Invoke-Request @('list')); Set-Busy $false 'دوس على أي لينك عشان تفتحه.' })
$btnSite.add_Click({
  $remote = (& git -C $Root remote get-url origin) 2>$null
  if ($remote -match 'github\.com[:/]([^/]+)/([^/.]+)') { Start-Process ("https://{0}.github.io/{1}/" -f $Matches[1].ToLower(), $Matches[2]) }
})

$btnBrowse.add_Click({
  $dlg = New-Object Windows.Forms.FolderBrowserDialog
  $dlg.Description = 'اختار فولدر قاعدة البيانات (اللي بينتهي بـ .gdb)'
  $dlg.ShowNewFolderButton = $false
  $cur = $txtGdb.Text.Trim().Trim('"')
  if ($cur -and (Test-Path $cur)) { $dlg.SelectedPath = $cur }
  if ($dlg.ShowDialog($form) -eq 'OK') { $txtGdb.Text = $dlg.SelectedPath; Update-Layers }
})
$txtGdb.add_Leave({ Update-Layers })
$cmbLayer.add_Enter({ Update-Layers })
$script:loadedGdb = ''
$script:layerNames = @()

$form.add_Shown({ $txt.Focus() })
[void]$form.ShowDialog()
