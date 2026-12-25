# Standardized 1080x1350 (4:5) Facebook post layout renderer.
# Mirrors generate-layout-preview-pngs.ps1 at exact 2.5x scale (432x540 -> 1080x1350)
# across L01-L16, variants (RIGHT, BOTTOM), and treatments (CLEAN, QUOTE, NEWS, QUESTION, MATCHUP, INFO, OVERLAY).
using namespace System.Drawing
using namespace System.Drawing.Drawing2D
using namespace System.Drawing.Imaging

param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('L01','L02','L03','L04','L05','L06','L07','L08','L09','L10','L11','L12','L13','L14','L15','L16')]
  [string]$LayoutId,

  [ValidateSet('CLEAN','QUOTE','NEWS','QUESTION','MATCHUP','INFO','OVERLAY')]
  [string]$ImageStyle = '',

  [ValidateSet('','DEFAULT','RIGHT','BOTTOM')]
  [string]$LayoutVariant = '',

  [Parameter(Mandatory = $true)]
  [string[]]$Photos,

  [Parameter(Mandatory = $true)]
  [string]$OutputPath,

  [string[]]$Lines = @(),
  [string]$Text = '',
  [int[]]$HighlightLines = @(),
  [string]$RibbonText = 'BREAKING NEWS',
  [string]$Title = '',
  [string]$Subtitle = '',
  [string[]]$StatValues = @(),
  [string[]]$StatLabels = @(),
  [double[]]$FocusX = @(),
  [double[]]$FocusY = @(),

  [ValidateSet('BottomRight','BottomLeft','TopRight','TopLeft')]
  [string]$InsetCorner = 'BottomRight'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$defaultStyles = @{
  L01 = 'CLEAN'; L02 = 'CLEAN'; L03 = 'CLEAN'; L04 = 'CLEAN'
  L05 = 'CLEAN'; L06 = 'CLEAN'; L07 = 'CLEAN'; L08 = 'CLEAN'
  L09 = 'INFO';  L10 = 'CLEAN'; L11 = 'QUOTE'; L12 = 'NEWS'
  L13 = 'CLEAN'; L14 = 'CLEAN'; L15 = 'CLEAN'; L16 = 'OVERLAY'
}
$allowedStyles = @{
  L01 = @('CLEAN','QUESTION')
  L02 = @('CLEAN','QUESTION','INFO')
  L03 = @('CLEAN')
  L04 = @('CLEAN','MATCHUP')
  L05 = @('CLEAN')
  L06 = @('CLEAN')
  L07 = @('CLEAN')
  L08 = @('CLEAN')
  L09 = @('INFO')
  L10 = @('CLEAN')
  L11 = @('QUOTE')
  L12 = @('NEWS')
  L13 = @('CLEAN')
  L14 = @('CLEAN','INFO')
  L15 = @('CLEAN')
  L16 = @('OVERLAY')
}
$requiredPhotos = @{
  L01 = 1; L02 = 1; L03 = 2; L04 = 2; L05 = 3; L06 = 3; L07 = 4; L08 = 5
  L09 = 9; L11 = 1; L12 = 1; L13 = 2; L14 = 2; L15 = 1; L16 = 1
}

if ([string]::IsNullOrWhiteSpace($ImageStyle)) {
  $ImageStyle = $defaultStyles[$LayoutId]
}
if ($allowedStyles[$LayoutId] -notcontains $ImageStyle) {
  throw "Invalid ImageStyle '$ImageStyle' for LayoutId '$LayoutId'. Allowed: $($allowedStyles[$LayoutId] -join ', ')"
}

if ($LayoutId -eq 'L10') {
  if ($Photos.Count -lt 3 -or $Photos.Count -gt 5) {
    throw "L10 requires between 3 and 5 input photos (received $($Photos.Count))."
  }
} else {
  $need = $requiredPhotos[$LayoutId]
  if ($Photos.Count -lt $need) {
    throw "Layout '$LayoutId' requires $need photo(s), but only $($Photos.Count) provided."
  }
}

foreach ($p in $Photos) {
  if (-not (Test-Path -LiteralPath $p)) {
    throw "Input photo not found: $p"
  }
}

$sourcesRoot = Join-Path $PSScriptRoot '../public/facebook/layout-previews/sources'
$montserratPath = Join-Path $sourcesRoot 'Montserrat-Bold.ttf'
$archivoPath = Join-Path $sourcesRoot 'ArchivoBlack-Regular.ttf'
if (-not (Test-Path -LiteralPath $montserratPath)) { throw "Missing font: $montserratPath" }
if (-not (Test-Path -LiteralPath $archivoPath)) { throw "Missing font: $archivoPath" }

$fonts = [System.Drawing.Text.PrivateFontCollection]::new()
$fonts.AddFontFile((Resolve-Path -LiteralPath $montserratPath).Path)
$fonts.AddFontFile((Resolve-Path -LiteralPath $archivoPath).Path)
$face = $fonts.Families | Where-Object { $_.Name -eq 'Montserrat' } | Select-Object -First 1
$archivoFace = $fonts.Families | Where-Object { $_.Name -match 'Archivo' } | Select-Object -First 1
if (-not $face) { throw 'Failed to load Montserrat Bold family.' }
if (-not $archivoFace) { throw 'Failed to load Archivo Black family.' }

function Split-BalancedLines([string]$rawText, [int]$preferredChars = 19, [int]$maxLines = 4) {
  $clean = ($rawText -replace '\s+', ' ').Trim()
  if ([string]::IsNullOrWhiteSpace($clean)) { return @() }
  $words = $clean.Split(' ')
  if ($words.Count -eq 1 -or $clean.Length -le $preferredChars) { return @($clean) }

  $minLines = if ($clean.Length -le ($preferredChars * 2)) { 2 } elseif ($clean.Length -le ($preferredChars * 3)) { 3 } else { [Math]::Min(4, $maxLines) }
  for ($targetCount = $minLines; $targetCount -le $maxLines; $targetCount++) {
    $startLimit = [Math]::Max(12, [int][Math]::Ceiling($clean.Length / [double]$targetCount))
    for ($limit = $startLimit; $limit -le $clean.Length; $limit++) {
      $result = [System.Collections.Generic.List[string]]::new()
      $current = ''
      foreach ($w in $words) {
        $candidate = if ($current.Length -eq 0) { $w } else { "$current $w" }
        if ($candidate.Length -le $limit -or $current.Length -eq 0) {
          $current = $candidate
        } else {
          $result.Add($current)
          $current = $w
        }
      }
      if ($current.Length -gt 0) { $result.Add($current) }
      if ($result.Count -le $targetCount) {
        if ($targetCount -lt $maxLines -and ($result | Measure-Object -Property Length -Maximum).Maximum -gt ($preferredChars + 5)) {
          break
        }
        return $result.ToArray()
      }
    }
  }
  return @($clean)
}

$resolvedLines = @($Lines | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { $_.Trim() })
$maxAllowedLines = if ($ImageStyle -eq 'NEWS') { 3 } else { 4 }
if ($resolvedLines.Count -gt $maxAllowedLines) {
  $head = if ($maxAllowedLines -gt 1) { @($resolvedLines[0..($maxAllowedLines - 2)]) } else { @() }
  $tail = ($resolvedLines[($maxAllowedLines - 1)..($resolvedLines.Count - 1)] -join ' ')
  $resolvedLines = @($head + @($tail))
}
if ($resolvedLines.Count -eq 0 -and -not [string]::IsNullOrWhiteSpace($Text)) {
  $prefChars = if ($ImageStyle -eq 'NEWS') { 24 } else { 19 }
  $resolvedLines = @(Split-BalancedLines -rawText $Text -preferredChars $prefChars -maxLines $maxAllowedLines)
}

function Get-FocusValue([double[]]$arr, [int]$idx, [double]$fallback) {
  if ($arr -and $idx -lt $arr.Count) {
    return [Math]::Max(0.0, [Math]::Min(1.0, $arr[$idx]))
  }
  return $fallback
}

function Draw-CoverImage([Graphics]$gfx, [string]$photoPath, [float]$x, [float]$y, [float]$w, [float]$h, [double]$fx = 0.5, [double]$fy = 0.12) {
  $img = [Image]::FromFile((Resolve-Path -LiteralPath $photoPath).Path)
  try {
    $sw = [double]$img.Width
    $sh = [double]$img.Height
    $scale = [Math]::Max($w / $sw, $h / $sh)
    $cw = $w / $scale
    $ch = $h / $scale
    $sx = [Math]::Max(0.0, [Math]::Min(($sw - $cw) * $fx, $sw - $cw))
    $sy = [Math]::Max(0.0, [Math]::Min(($sh - $ch) * $fy, $sh - $ch))

    $attr = [ImageAttributes]::new()
    try {
      $attr.SetWrapMode([WrapMode]::TileFlipXY)
      $destPts = [PointF[]]@(
        [PointF]::new($x, $y),
        [PointF]::new($x + $w, $y),
        [PointF]::new($x, $y + $h)
      )
      $srcRect = [RectangleF]::new([float]$sx, [float]$sy, [float]$cw, [float]$ch)
      $gfx.DrawImage($img, $destPts, $srcRect, [GraphicsUnit]::Pixel, $attr)
    } finally {
      $attr.Dispose()
    }
  } finally {
    $img.Dispose()
  }
}

# Exact 2.5x of 3-tier editorial Add-TranslucentFade:
# Tier 1 (startY..fullY): 0% entry curving via smoothstep to breathable midAlpha (~82%).
# Tier 2 (fullY..anchorY): gentle glide behind text zone (~82% -> ~89%) keeping natural depth.
# Tier 3 (anchorY..1350): grounded bottom anchor settling to botAlpha (~92.5%) with zero side gaps.
function Add-TranslucentBottomFade([Graphics]$gfx, [int]$startY = 800, [int]$fullY = 1025, [int]$midAlpha = 210, [int]$botAlpha = 236) {
  $prev = $gfx.SmoothingMode
  $gfx.SmoothingMode = 'None'
  $anchorY = [Math]::Min(1300, [int][Math]::Round($fullY + (1350 - $fullY) * 0.65))
  $anchorAlpha = [int][Math]::Round($midAlpha + ($botAlpha - $midAlpha) * 0.72)
  for ($y = $startY; $y -lt 1350; $y++) {
    if ($y -lt $fullY) {
      $t = ($y - $startY) / [double][Math]::Max(1, ($fullY - $startY))
      $s = ($t * $t) * (3.0 - 2.0 * $t)
      $a = [int][Math]::Round($midAlpha * $s)
    } elseif ($y -lt $anchorY) {
      $t = ($y - $fullY) / [double][Math]::Max(1, ($anchorY - $fullY))
      $s = ($t * $t) * (3.0 - 2.0 * $t)
      $a = [int][Math]::Round($midAlpha + ($anchorAlpha - $midAlpha) * $s)
    } else {
      $t = ($y - $anchorY) / [double][Math]::Max(1, (1350 - $anchorY))
      $a = [int][Math]::Round($anchorAlpha + ($botAlpha - $anchorAlpha) * $t)
    }
    $br = [SolidBrush]::new([Color]::FromArgb($a, 0, 0, 0))
    $gfx.FillRectangle($br, -2, $y, 1084, 1)
    $br.Dispose()
  }
  $gfx.SmoothingMode = $prev
}

# Measure natural glyph path width at a given font size and tracking so multi-line blocks share one uniform scale.
function Get-LineNaturalWidth([Graphics]$gfx, [string]$str, [float]$size, [double]$tracking = 0.01, $family = $archivoFace) {
  if ([string]::IsNullOrWhiteSpace($str)) { return 0.0 }
  $glyphs = [GraphicsPath]::new()
  $fmt = [StringFormat]::GenericTypographic
  $style = if ($family.Name -match 'Archivo|Impact') { [FontStyle]::Regular } else { [FontStyle]::Bold }
  $font = [Font]::new($family, $size, $style, [GraphicsUnit]::Pixel)
  try {
    $fmt.FormatFlags = $fmt.FormatFlags -bor [StringFormatFlags]::MeasureTrailingSpaces
    $cursor = 0.0
    foreach ($letter in $str.ToUpperInvariant().ToCharArray()) {
      $ch = [string]$letter
      $glyphs.AddString($ch, $family, [int]$style, $size, [PointF]::new([float]$cursor, 0.0), $fmt)
      $cursor += $gfx.MeasureString($ch, $font, [PointF]::Empty, $fmt).Width + ($size * $tracking)
    }
    return [double]$glyphs.GetBounds().Width
  } finally {
    $glyphs.Dispose()
    $fmt.Dispose()
    $font.Dispose()
  }
}

function Get-UniformBlockSize([Graphics]$gfx, [string[]]$blockLines, [float]$baseSize, [float]$maxWidth, [double]$tracking = 0.01, $family = $archivoFace) {
  $widest = 0.0
  foreach ($ln in $blockLines) {
    $w = Get-LineNaturalWidth -gfx $gfx -str $ln -size $baseSize -tracking $tracking -family $family
    if ($w -gt $widest) { $widest = $w }
  }
  if ($widest -le $maxWidth -or $widest -le 0.01) { return $baseSize }
  return [float]($baseSize * ($maxWidth / $widest))
}

# Exact 2.5x of Add-LineText from generate-layout-preview-pngs.ps1.
function Add-CenteredLine([Graphics]$gfx, [string]$str, [float]$y, [float]$size, [Brush]$brush, [float]$x = 540.0, [float]$maxWidth = 990.0, [double]$tracking = 0.035, [switch]$Italic, $family = $face) {
  if ([string]::IsNullOrWhiteSpace($str)) { return }
  $glyphs = [GraphicsPath]::new()
  $fmt = [StringFormat]::GenericTypographic
  $style = if ($family.Name -match 'Archivo|Impact') { [FontStyle]::Regular } else { [FontStyle]::Bold }
  $font = [Font]::new($family, $size, $style, [GraphicsUnit]::Pixel)
  try {
    $fmt.FormatFlags = $fmt.FormatFlags -bor [StringFormatFlags]::MeasureTrailingSpaces
    $cursor = 0.0
    foreach ($letter in $str.ToUpperInvariant().ToCharArray()) {
      $ch = [string]$letter
      $glyphs.AddString($ch, $family, [int]$style, $size, [PointF]::new([float]$cursor, 0.0), $fmt)
      $cursor += $gfx.MeasureString($ch, $font, [PointF]::Empty, $fmt).Width + ($size * $tracking)
    }
    if ($Italic) {
      $slant = [Matrix]::new()
      $slant.Shear(-0.19, 0.0)
      $glyphs.Transform($slant)
      $slant.Dispose()
    }
    $box = $glyphs.GetBounds()
    if ($box.Width -le 0.01) { return }
    $fit = [Math]::Min(1.0, $maxWidth / $box.Width)
    $state = $gfx.Save()
    $gfx.TranslateTransform($x, $y)
    $gfx.ScaleTransform([float]$fit, [float]$fit)
    $gfx.TranslateTransform(-$box.X - ($box.Width / 2.0), -$box.Y - ($box.Height / 2.0))
    $gfx.FillPath($brush, $glyphs)
    $gfx.Restore($state)
  } finally {
    $glyphs.Dispose()
    $fmt.Dispose()
    $font.Dispose()
  }
}

# Exact 2.5x of dynamic Add-NewsRibbon.
function Add-NewsRibbon1080([Graphics]$gfx, [string]$label, [double]$ribbonTopY = 1065.0) {
  $ink = [SolidBrush]::new([Color]::FromArgb(207, 42, 37))
  $rTop = [float]$ribbonTopY
  $rBot = [float]($ribbonTopY + 62.5)
  try {
    foreach ($seg in @(@(60.0, 372.5), @(442.5, 17.5), @(470.0, 17.5))) {
      $sx = [float]$seg[0]
      $sw = [float]$seg[1]
      $pts = [PointF[]]@(
        [PointF]::new($sx + 27.5, $rTop),
        [PointF]::new($sx + $sw + 27.5, $rTop),
        [PointF]::new($sx + $sw, $rBot),
        [PointF]::new($sx, $rBot)
      )
      $gfx.FillPolygon($ink, $pts)
    }
    $underlinePts = [PointF[]]@(
      [PointF]::new(270.0, $rBot),
      [PointF]::new(467.5, $rBot),
      [PointF]::new(460.0, $rBot + 12.5),
      [PointF]::new(262.5, $rBot + 12.5)
    )
    $gfx.FillPolygon([Brushes]::White, $underlinePts)
    $ribbonStr = if ([string]::IsNullOrWhiteSpace($label)) { 'BREAKING NEWS' } else { $label }
    Add-CenteredLine -gfx $gfx -str $ribbonStr -y ($rTop + 32.5) -size 35.0 -brush ([Brushes]::White) -x 260.0 -maxWidth 340.0 -tracking 0.02 -family $archivoFace
  } finally {
    $ink.Dispose()
  }
}

function Save-PngAtomically([Bitmap]$bmp, [string]$targetPath) {
  $dir = Split-Path -Parent $targetPath
  if (-not [string]::IsNullOrWhiteSpace($dir) -and -not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
  }
  $bmp.Save($targetPath, [ImageFormat]::Png)
}

# Handle L10 multi-photo album (3-5 separate 1080x1350 files, never a stack graphic).
if ($LayoutId -eq 'L10') {
  $outDir = if (Test-Path -LiteralPath $OutputPath -PathType Container) {
    $OutputPath
  } elseif ($OutputPath -match '\.png$') {
    Split-Path -Parent $OutputPath
  } else {
    $OutputPath
  }
  if (-not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
  }
  for ($idx = 0; $idx -lt $Photos.Count; $idx++) {
    $card = [Bitmap]::new(1080, 1350)
    $gfx = [Graphics]::FromImage($card)
    try {
      $gfx.Clear([Color]::White)
      $gfx.SmoothingMode = 'AntiAlias'
      $gfx.InterpolationMode = 'HighQualityBicubic'
      $fx = Get-FocusValue $FocusX $idx 0.5
      $fy = Get-FocusValue $FocusY $idx 0.12
      Draw-CoverImage $gfx $Photos[$idx] 0 0 1080 1350 $fx $fy
      $fileName = ('media_{0:D2}.png' -f ($idx + 1))
      Save-PngAtomically $card (Join-Path $outDir $fileName)
    } finally {
      $gfx.Dispose()
      $card.Dispose()
    }
  }
  $fonts.Dispose()
  exit 0
}

$b = [Bitmap]::new(1080, 1350)
$g = [Graphics]::FromImage($b)
$gold = [SolidBrush]::new([Color]::FromArgb(255, 212, 42))
$ivory = [SolidBrush]::new([Color]::FromArgb(247, 243, 232))
$ink = [SolidBrush]::new([Color]::FromArgb(20, 20, 20))
$accentRed = [SolidBrush]::new([Color]::FromArgb(204, 24, 30))

try {
  $g.Clear([Color]::White)
  $g.SmoothingMode = 'AntiAlias'
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.TextRenderingHint = 'AntiAliasGridFit'

  # Pre-compute dynamic QUESTION panel geometry so photo fills exact (0..panelTop).
  $qPanelH = 405
  $qPanelTop = 945
  $qBlockSize = 67.5
  $qBlockStep = 83.7
  $qActiveLines = @()
  if ($ImageStyle -eq 'QUESTION') {
    if ($resolvedLines.Count -eq 0) { throw 'QUESTION requires -Lines or -Text.' }
    $qn = [Math]::Min($resolvedLines.Count, 4)
    $qActiveLines = @($resolvedLines[0..($qn - 1)])
    $qBase = if ($qn -le 2) { 72.5 } elseif ($qn -eq 3) { 67.5 } else { 57.5 }
    $qBlockSize = Get-UniformBlockSize -gfx $g -blockLines $qActiveLines -baseSize $qBase -maxWidth 960.0 -tracking 0.01 -family $archivoFace
    $qBlockStep = $qBlockSize * 1.24
    $qHalf = $qBlockSize * 0.37
    $qTextH = (($qn - 1) * $qBlockStep) + (2.0 * $qHalf)
    # Adaptive panel height inside 23%-30% safe zone (310px..405px), exact 2.5x of preview (124..162)
    $qPanelH = [int]([Math]::Round([Math]::Max(124.0, [Math]::Min(162.0, ($qTextH / 2.5) + 66.0))) * 2.5)
    $qPanelTop = 1350 - $qPanelH
  }

  # Step 1: Render base photo geometry for LayoutId.
  switch ($LayoutId) {
    { $_ -in @('L01','L02','L11','L12','L15','L16') } {
      $fx = Get-FocusValue $FocusX 0 0.5
      $fy = Get-FocusValue $FocusY 0 0.12
      if ($ImageStyle -eq 'QUESTION') {
        Draw-CoverImage $g $Photos[0] 0 0 1080 $qPanelTop $fx $fy
      } else {
        Draw-CoverImage $g $Photos[0] 0 0 1080 1350 $fx $fy
      }
    }
    'L03' {
      Draw-CoverImage $g $Photos[0] 0 0 1080 727.5 (Get-FocusValue $FocusX 0 0.5) (Get-FocusValue $FocusY 0 0.08)
      $clipPath = [GraphicsPath]::new()
      $clipPath.AddPolygon([PointF[]]@(
        [PointF]::new(0.0, 725.0),
        [PointF]::new(1080.0, 635.0),
        [PointF]::new(1080.0, 1350.0),
        [PointF]::new(0.0, 1350.0)
      ))
      $g.SetClip($clipPath)
      Draw-CoverImage $g $Photos[1] 0 635 1080 715 (Get-FocusValue $FocusX 1 0.5) (Get-FocusValue $FocusY 1 0.0)
      $g.ResetClip()
      $clipPath.Dispose()
      $seamPen = [Pen]::new([Color]::White, 5.0)
      $g.DrawLine($seamPen, -4.0, 725.33, 1084.0, 634.67)
      $seamPen.Dispose()
    }
    { $_ -in @('L04','L13') } {
      Draw-CoverImage $g $Photos[0] 0 0 540 1350 (Get-FocusValue $FocusX 0 0.5) (Get-FocusValue $FocusY 0 0.12)
      Draw-CoverImage $g $Photos[1] 540 0 540 1350 (Get-FocusValue $FocusX 1 0.5) (Get-FocusValue $FocusY 1 0.12)
    }
    'L05' {
      $isRight = ($LayoutVariant -eq 'RIGHT')
      if ($isRight) {
        $edge = 0.0; $a = 582.5; $joint = 507.5; $base = 565.0; $heroX = 507.5; $detailX = 0.0
      } else {
        $edge = 1080.0; $a = 497.5; $joint = 572.5; $base = 515.0; $heroX = 0.0; $detailX = 497.5
      }
      Draw-CoverImage $g $Photos[0] $heroX 0 572.5 1350 (Get-FocusValue $FocusX 0 0.5) (Get-FocusValue $FocusY 0 0.12)
      $pTop = [PointF]::new($a, 0.0)
      $pMid = [PointF]::new($joint, 712.5)
      $pEnd = [PointF]::new($base, 1350.0)
      $pSide = [PointF]::new($edge, 745.0)
      $upper = [GraphicsPath]::new()
      $lower = [GraphicsPath]::new()
      $upper.AddPolygon([PointF[]]@([PointF]::new($edge, 0.0), $pTop, $pMid, $pSide))
      $lower.AddPolygon([PointF[]]@($pSide, $pMid, $pEnd, [PointF]::new($edge, 1350.0)))
      $g.SetClip($upper)
      Draw-CoverImage $g $Photos[1] $detailX 0 582.5 747.5 (Get-FocusValue $FocusX 1 0.5) (Get-FocusValue $FocusY 1 0.0)
      $g.SetClip($lower)
      Draw-CoverImage $g $Photos[2] $detailX 710.0 582.5 640.0 (Get-FocusValue $FocusX 2 0.5) (Get-FocusValue $FocusY 2 0.0)
      $g.ResetClip()
      $upper.Dispose()
      $lower.Dispose()
      $pen = [Pen]::new([Color]::White, 7.5)
      $g.DrawLines($pen, [PointF[]]@($pTop, $pMid, $pEnd))
      $g.DrawLine($pen, $pSide, $pMid)
      $g.DrawRectangle($pen, 2.5, 2.5, 1075.0, 1345.0)
      $pen.Dispose()
    }
    'L06' {
      if ($LayoutVariant -eq 'BOTTOM') {
        Draw-CoverImage $g $Photos[0] 0 0 537.5 625.0 (Get-FocusValue $FocusX 0 0.5) (Get-FocusValue $FocusY 0 0.12)
        Draw-CoverImage $g $Photos[1] 542.5 0 537.5 625.0 (Get-FocusValue $FocusX 1 0.5) (Get-FocusValue $FocusY 1 0.12)
        Draw-CoverImage $g $Photos[2] 0 630.0 1080.0 720.0 (Get-FocusValue $FocusX 2 0.5) (Get-FocusValue $FocusY 2 0.12)
      } else {
        Draw-CoverImage $g $Photos[0] 0 0 1080.0 787.5 (Get-FocusValue $FocusX 0 0.5) (Get-FocusValue $FocusY 0 0.14)
        Draw-CoverImage $g $Photos[1] 0 787.5 540.0 562.5 (Get-FocusValue $FocusX 1 0.5) (Get-FocusValue $FocusY 1 0.12)
        Draw-CoverImage $g $Photos[2] 540.0 787.5 540.0 562.5 (Get-FocusValue $FocusX 2 0.5) (Get-FocusValue $FocusY 2 0.12)
      }
    }
    'L07' {
      Draw-CoverImage $g $Photos[0] 0 0 537.5 672.5 (Get-FocusValue $FocusX 0 0.5) (Get-FocusValue $FocusY 0 0.12)
      Draw-CoverImage $g $Photos[1] 542.5 0 537.5 672.5 (Get-FocusValue $FocusX 1 0.5) (Get-FocusValue $FocusY 1 0.12)
      Draw-CoverImage $g $Photos[2] 0 677.5 537.5 672.5 (Get-FocusValue $FocusX 2 0.5) (Get-FocusValue $FocusY 2 0.12)
      Draw-CoverImage $g $Photos[3] 542.5 677.5 537.5 672.5 (Get-FocusValue $FocusX 3 0.5) (Get-FocusValue $FocusY 3 0.12)
    }
    'L08' {
      Draw-CoverImage $g $Photos[0] 272.5 0 535.0 1350.0 (Get-FocusValue $FocusX 0 0.5) (Get-FocusValue $FocusY 0 0.12)
      Draw-CoverImage $g $Photos[1] 0 0 267.5 672.5 (Get-FocusValue $FocusX 1 0.5) (Get-FocusValue $FocusY 1 0.12)
      Draw-CoverImage $g $Photos[2] 0 677.5 267.5 672.5 (Get-FocusValue $FocusX 2 0.5) (Get-FocusValue $FocusY 2 0.12)
      Draw-CoverImage $g $Photos[3] 812.5 0 267.5 672.5 (Get-FocusValue $FocusX 3 0.5) (Get-FocusValue $FocusY 3 0.12)
      Draw-CoverImage $g $Photos[4] 812.5 677.5 267.5 672.5 (Get-FocusValue $FocusX 4 0.5) (Get-FocusValue $FocusY 4 0.12)
    }
    'L09' {
      for ($i = 0; $i -lt 9; $i++) {
        $tx = 360.0 * ($i % 3)
        $ty = 450.0 * [Math]::Floor($i / 3)
        Draw-CoverImage $g $Photos[$i] $tx $ty 360.0 450.0 (Get-FocusValue $FocusX $i 0.5) (Get-FocusValue $FocusY $i 0.12)
        $g.FillEllipse([Brushes]::Black, $tx + 12.5, $ty + 365.0, 70.0, 70.0)
        Add-CenteredLine -gfx $g -str ([string][char](65 + $i)) -y ($ty + 400.0) -size 42.5 -brush ([Brushes]::White) -x ($tx + 47.5) -maxWidth 60.0 -family $face
      }
    }
    'L14' {
      Draw-CoverImage $g $Photos[0] 0 0 1080 1350 (Get-FocusValue $FocusX 0 0.5) (Get-FocusValue $FocusY 0 0.12)
      $effectiveCorner = if ($ImageStyle -eq 'INFO' -and $InsetCorner -eq 'BottomRight') { 'TopRight' } else { $InsetCorner }
      $d = 365.0
      switch ($effectiveCorner) {
        'BottomRight' { $ix = 665.0; $iy = 895.0 }
        'BottomLeft'  { $ix = 50.0;  $iy = 895.0 }
        'TopRight'    { $ix = 665.0; $iy = 50.0  }
        'TopLeft'     { $ix = 50.0;  $iy = 50.0  }
      }
      $circle = [GraphicsPath]::new()
      $circle.AddEllipse($ix, $iy, $d, $d)
      $state = $g.Save()
      $g.SetClip($circle)
      Draw-CoverImage $g $Photos[1] $ix $iy $d $d (Get-FocusValue $FocusX 1 0.5) (Get-FocusValue $FocusY 1 0.12)
      $g.Restore($state)
      $pen = [Pen]::new([Color]::White, 7.5)
      $g.DrawPath($pen, $circle)
      $pen.Dispose()
      $circle.Dispose()
    }
  }

  # Step 2: Render ImageStyle graphic overlays & typography.
  switch ($ImageStyle) {
    'CLEAN' { }

    'QUESTION' {
      $g.FillRectangle($ivory, 0, $qPanelTop, 1080, $qPanelH)
      $n = $qActiveLines.Count
      $hi = if ($HighlightLines.Count -gt 0) { $HighlightLines } else { @($n) }
      $centerY = $qPanelTop + ($qPanelH / 2.0) - 5.0
      $startLineY = $centerY - (($n - 1) * $qBlockStep / 2.0)
      for ($i = 0; $i -lt $n; $i++) {
        $br = if ($hi -contains ($i + 1)) { $accentRed } else { $ink }
        Add-CenteredLine -gfx $g -str $qActiveLines[$i] -y ($startLineY + $i * $qBlockStep) -size $qBlockSize -brush $br -x 540.0 -maxWidth 960.0 -tracking 0.01 -family $archivoFace
      }
    }

    'QUOTE' {
      if ($resolvedLines.Count -eq 0) { throw 'L11:QUOTE requires -Lines or -Text.' }
      $n = [Math]::Min($resolvedLines.Count, 4)
      $activeLines = @($resolvedLines[0..($n - 1)])
      $defaultHi = if ($n -ge 3) { @(2) } else { @($n) }
      $hi = if ($HighlightLines.Count -gt 0) { $HighlightLines } else { $defaultHi }
      $baseSize = if ($n -le 2) { 66.0 } elseif ($n -eq 3) { 60.0 } else { 54.0 }
      $size = Get-UniformBlockSize -gfx $g -blockLines $activeLines -baseSize $baseSize -maxWidth 960.0 -tracking 0.01 -family $archivoFace
      $step = $size * 1.24
      $halfCap = $size * 0.37
      $bottomSafe = if ($n -le 2) { 105.0 } else { 95.0 }
      $lastY = 1350.0 - $bottomSafe - $halfCap
      $firstY = $lastY - (($n - 1) * $step)
      # Restore exact original L11 header separation (38px on 432x540 = 95px on 1080x1350 above line 1 center)
      $headerY = $firstY - 95.0

      $fadeStart = [int]([Math]::Round(($headerY / 2.5) - 74.0) * 2.5)
      $fadeFull = [int]([Math]::Round(($headerY / 2.5) + 16.0) * 2.5)
      Add-TranslucentBottomFade $g $fadeStart $fadeFull 210 236

      $barY = [float]([Math]::Round($headerY / 2.5) * 2.5)
      $g.FillRectangle([Brushes]::Crimson, 170.0, $barY, 295.0, 5.0)
      $g.FillRectangle([Brushes]::Crimson, 615.0, $barY, 295.0, 5.0)
      Add-CenteredLine -gfx $g -str ([string][char]0x201D) -y $headerY -size 140.0 -brush ([Brushes]::Crimson) -x 540.0 -maxWidth 100.0 -family $face

      for ($i = 0; $i -lt $n; $i++) {
        $br = if ($hi -contains ($i + 1)) { $gold } else { [Brushes]::White }
        Add-CenteredLine -gfx $g -str $activeLines[$i] -y ($firstY + $i * $step) -size $size -brush $br -x 540.0 -maxWidth 960.0 -tracking 0.01 -family $archivoFace
      }
    }

    'NEWS' {
      if ($resolvedLines.Count -eq 0) { throw 'L12:NEWS requires -Lines or -Text.' }
      $n = [Math]::Min($resolvedLines.Count, 3)
      $activeLines = @($resolvedLines[0..($n - 1)])
      $baseSize = if ($n -eq 1) { 57.5 } elseif ($n -eq 2) { 52.5 } else { 46.5 }
      $size = Get-UniformBlockSize -gfx $g -blockLines $activeLines -baseSize $baseSize -maxWidth 950.0 -tracking 0.01 -family $archivoFace
      $step = $size * 1.26
      $halfCap = $size * 0.37
      $bottomSafe = if ($n -eq 1) { 105.0 } else { 95.0 }
      $lastY = 1350.0 - $bottomSafe - $halfCap
      $firstY = $lastY - (($n - 1) * $step)
      $ribbonTopY = [Math]::Round(($firstY - 135.0) / 2.5) * 2.5

      $fadeStart = [int]([Math]::Round(($ribbonTopY / 2.5) - 80.0) * 2.5)
      $fadeFull = [int]([Math]::Round(($ribbonTopY / 2.5) + 10.0) * 2.5)
      Add-TranslucentBottomFade $g $fadeStart $fadeFull 212 236
      Add-NewsRibbon1080 $g $RibbonText $ribbonTopY

      for ($i = 0; $i -lt $n; $i++) {
        $br = if ($HighlightLines -contains ($i + 1)) { $gold } else { [Brushes]::White }
        Add-CenteredLine -gfx $g -str $activeLines[$i] -y ($firstY + $i * $step) -size $size -brush $br -x 540.0 -maxWidth 950.0 -tracking 0.01 -family $archivoFace
      }
    }

    'OVERLAY' {
      if ($resolvedLines.Count -eq 0) { throw 'L16:OVERLAY requires -Lines or -Text.' }
      $n = [Math]::Min($resolvedLines.Count, 4)
      $activeLines = @($resolvedLines[0..($n - 1)])
      $hi = if ($HighlightLines.Count -gt 0) { $HighlightLines } else { @($n) }
      $baseSize = if ($n -le 2) { 72.5 } elseif ($n -eq 3) { 67.5 } else { 58.0 }
      $size = Get-UniformBlockSize -gfx $g -blockLines $activeLines -baseSize $baseSize -maxWidth 960.0 -tracking 0.01 -family $archivoFace
      $step = $size * 1.24
      $halfCap = $size * 0.37
      $bottomSafe = if ($n -le 2) { 105.0 } else { 95.0 }
      $lastY = 1350.0 - $bottomSafe - $halfCap
      $firstY = $lastY - (($n - 1) * $step)
      $topEdge = $firstY - $halfCap

      $fadeStart = [int]([Math]::Round(($topEdge / 2.5) - 86.0) * 2.5)
      $fadeFull = [int]([Math]::Round($topEdge / 2.5) * 2.5)
      Add-TranslucentBottomFade $g $fadeStart $fadeFull 210 236

      for ($i = 0; $i -lt $n; $i++) {
        $br = if ($hi -contains ($i + 1)) { $gold } else { [Brushes]::White }
        Add-CenteredLine -gfx $g -str $activeLines[$i] -y ($firstY + $i * $step) -size $size -brush $br -x 540.0 -maxWidth 960.0 -tracking 0.01 -family $archivoFace
      }
    }

    'MATCHUP' {
      Add-TranslucentBottomFade $g 760 995 212 236
      $vsLabel = if (-not [string]::IsNullOrWhiteSpace($Title)) { $Title } else { 'VS' }
      $sub = if (-not [string]::IsNullOrWhiteSpace($Subtitle)) {
        $Subtitle
      } elseif ($resolvedLines.Count -gt 0) {
        $resolvedLines[0]
      } else {
        ''
      }
      Add-CenteredLine -gfx $g -str $vsLabel -y 1055.0 -size 155.0 -brush ([Brushes]::White) -x 540.0 -maxWidth 960.0 -family $face
      if (-not [string]::IsNullOrWhiteSpace($sub)) {
        Add-CenteredLine -gfx $g -str $sub -y 1220.0 -size 95.0 -brush ([Brushes]::White) -x 540.0 -maxWidth 960.0 -family $face
      }
    }

    'INFO' {
      if ($LayoutId -ne 'L09') {
        if ($StatValues.Count -eq 0 -or $StatValues.Count -ne $StatLabels.Count) {
          throw 'INFO style on L02/L14 requires matching -StatValues and -StatLabels arrays.'
        }
        Add-TranslucentBottomFade $g 740 960 212 236
        if (-not [string]::IsNullOrWhiteSpace($Title)) {
          Add-CenteredLine -gfx $g -str $Title -y 985.0 -size 75.0 -brush ([Brushes]::White) -x 540.0 -maxWidth 960.0 -family $face
        }
        $cols = $StatValues.Count
        $colW = 1080.0 / $cols
        $maxColW = $colW - 40.0
        for ($i = 0; $i -lt $cols; $i++) {
          $cx = ($colW / 2.0) + ($colW * $i)
          Add-CenteredLine -gfx $g -str $StatValues[$i] -y 1135.0 -size 115.0 -brush ([Brushes]::White) -x $cx -maxWidth ([Math]::Min(317.5, $maxColW)) -family $face
          Add-CenteredLine -gfx $g -str $StatLabels[$i] -y 1235.0 -size 47.5 -brush ([Brushes]::White) -x $cx -maxWidth ([Math]::Min(320.0, $maxColW)) -family $face
        }
      }
    }
  }

  Save-PngAtomically $b $OutputPath
} finally {
  $gold.Dispose()
  $ivory.Dispose()
  $ink.Dispose()
  $accentRed.Dispose()
  $g.Dispose()
  $b.Dispose()
  $fonts.Dispose()
}
