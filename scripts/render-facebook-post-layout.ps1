# Standardized 1080x1350 (4:5) Facebook post layout renderer.
# Mirrors generate-layout-preview-pngs.ps1 at exact 2.5x scale (432x540 -> 1080x1350)
# across every layout, variant (RIGHT, BOTTOM) and treatment listed in the ValidateSets below.
using namespace System.Drawing
using namespace System.Drawing.Drawing2D
using namespace System.Drawing.Imaging

param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('L01','L02','L03','L04','L05','L06','L07','L08','L09','L10','L11','L12','L13','L14','L15','L16','L17','L18','L19','L20','L21','L22','L23')]
  [string]$LayoutId,

  [ValidateSet('CLEAN','QUOTE','NEWS','QUESTION','SIGN','MATCHUP','INFO','OVERLAY','HEADLINE','BIRTHDAY','HEAVENLY','MEMORIAL','WEDDING','ANNIVERSARY')]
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
  # MATCHUP: the name of each side, printed above the centre word over its own photo.
  [string]$LeftLabel = '',
  [string]$RightLabel = '',
  [string[]]$StatValues = @(),
  [string[]]$StatLabels = @(),
  # SIGN: the blank sign's rectangle on the final 1080x1350 canvas as x,y,width,height.
  [double[]]$SignBox = @(),
  [string[]]$CellNames = @(),
  [string[]]$CellRoles = @(),
  [string[]]$CellNotes = @(),
  [string[]]$RowLabels = @(),
  [string[]]$HighlightWords = @(),
  [double[]]$FocusX = @(),
  [double[]]$FocusY = @(),
  # One box per photo, in panel order: "x,y,w,h;x,y,w,h" as 0-1 fractions of that source photo. The box holds the
  # head and shoulders of everyone who matters. The crop keeps it whole or the render is refused.
  [string]$SubjectBoxes = '',
  # BIRTHDAY, HEAVENLY, MEMORIAL, WEDDING and L23: who, which age (or years married), and the years of a life or marriage.
  [string]$PersonName = '',
  [int]$Age = 0,
  [string]$LifeYears = '',
  [switch]$Belated,

  [ValidateSet('BottomRight','BottomLeft','TopRight','TopLeft')]
  [string]$InsetCorner = 'BottomRight'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

# Every layout and treatment prints the word AND, never a loose ampersand. Set names such as R&B or Q&A stay as they are.
foreach ($name in 'Lines','Text','RibbonText','Title','Subtitle','LeftLabel','RightLabel','StatLabels','CellNames','CellRoles','CellNotes','RowLabels','HighlightWords','PersonName') {
  $value = Get-Variable -Name $name -ValueOnly
  if ($value) { Set-Variable -Name $name -Value ($value -replace '\s+&\s+|^&\s+|\s+&$', ' AND ') }
}

$defaultStyles = @{
  L01 = 'CLEAN'; L02 = 'CLEAN'; L03 = 'CLEAN'; L04 = 'CLEAN'
  L05 = 'CLEAN'; L06 = 'CLEAN'; L07 = 'CLEAN'; L08 = 'CLEAN'
  L09 = 'INFO';  L10 = 'CLEAN'; L11 = 'QUOTE'; L12 = 'NEWS'
  L13 = 'CLEAN'; L14 = 'CLEAN'; L15 = 'CLEAN'; L16 = 'OVERLAY'
  L17 = 'INFO';  L18 = 'INFO'
  L19 = 'INFO'; L20 = 'INFO'; L21 = 'INFO'; L22 = 'INFO'; L23 = 'INFO'
}
$allowedStyles = @{
  L01 = @('CLEAN','QUESTION','HEADLINE','BIRTHDAY','HEAVENLY','MEMORIAL','WEDDING','ANNIVERSARY')
  L02 = @('CLEAN','QUESTION','SIGN','INFO','HEADLINE','BIRTHDAY','HEAVENLY','MEMORIAL','WEDDING','ANNIVERSARY')
  L03 = @('CLEAN','HEADLINE')
  L04 = @('CLEAN','MATCHUP','HEADLINE')
  L05 = @('CLEAN')
  L06 = @('CLEAN')
  L07 = @('CLEAN')
  L08 = @('CLEAN')
  L09 = @('INFO')
  L10 = @('CLEAN')
  L11 = @('QUOTE')
  L12 = @('NEWS')
  L13 = @('CLEAN','HEADLINE','BIRTHDAY','WEDDING','ANNIVERSARY')
  L14 = @('CLEAN','INFO','HEADLINE')
  L15 = @('CLEAN')
  L16 = @('OVERLAY')
  L17 = @('INFO')
  L18 = @('INFO')
  L19 = @('INFO'); L20 = @('INFO'); L21 = @('INFO'); L22 = @('INFO'); L23 = @('INFO')
}
$requiredPhotos = @{
  L01 = 1; L02 = 1; L03 = 2; L04 = 2; L05 = 3; L06 = 3; L07 = 4; L08 = 5
  L09 = 9; L11 = 1; L12 = 1; L13 = 2; L14 = 2; L15 = 1; L16 = 1
  L17 = 6; L18 = 8; L19 = 5; L20 = 9; L21 = 4; L22 = 12; L23 = 4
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
    throw "Layout '$LayoutId' requires $need photo(s), but only $($Photos.Count) provided. Pass lists with powershell -Command, not -File: -File joins 'a','b' into one value."
  }
}

# Group layouts label every face; refuse to render unlabeled or mismatched cells.
if ($LayoutId -eq 'L17' -and $CellNames.Count -lt 6) { throw "L17 requires 6 -CellNames (received $($CellNames.Count))." }
if ($LayoutId -eq 'L19' -and ($CellNames.Count -ne 4 -or $CellNotes.Count -ne 4)) { throw 'L19 requires 4 -CellNames (titles) and 4 -CellNotes (years).' }
if ($LayoutId -eq 'L20' -and ($CellNames.Count -ne 9 -or $CellNotes.Count -ne 9)) { throw 'L20 requires 9 -CellNames (titles) and 9 -CellNotes (years).' }
if ($LayoutId -eq 'L21' -and ($CellNotes.Count -ne 4 -or $CellRoles.Count -ne 4)) { throw 'L21 requires 4 -CellNotes (ages) and 4 -CellRoles (years).' }
if ($LayoutId -eq 'L22' -and ($CellNames.Count -ne 6 -or $CellRoles.Count -ne 6 -or $CellNotes.Count -ne 6)) { throw 'L22 requires 6 -CellNames, 6 -CellRoles (THEN) and 6 -CellNotes (NOW or RIP).' }
if ($LayoutId -eq 'L23' -and $CellNotes.Count -ne 3) { throw 'L23 requires 3 -CellNotes: the year of each small photo, oldest first.' }
if ($LayoutId -eq 'L23' -or $ImageStyle -in @('BIRTHDAY','HEAVENLY','MEMORIAL','WEDDING')) {
  if ([string]::IsNullOrWhiteSpace($PersonName)) { throw "$LayoutId $ImageStyle requires -PersonName." }
  if ($LifeYears -and $LifeYears -notmatch '^\s*\d{4}\s*-\s*\d{4}\s*$') { throw "-LifeYears must read '1936 - 2017'." }
}
if ($ImageStyle -eq 'BIRTHDAY' -and ($Age -lt 1 -or $LifeYears)) { throw 'BIRTHDAY is for a living person: pass -Age and no -LifeYears. Use HEAVENLY for someone who has died.' }
if ($ImageStyle -eq 'HEAVENLY' -and ($Age -lt 1 -or -not $LifeYears)) { throw 'HEAVENLY requires -Age (the age they would have turned) and -LifeYears.' }
if ($ImageStyle -eq 'WEDDING' -and $Age -lt 1) { throw 'WEDDING requires -Age: the years married (add -LifeYears ''1958 - 2008'' when one of them has died).' }
if ($ImageStyle -eq 'ANNIVERSARY' -and ([string]::IsNullOrWhiteSpace($Title) -or $Age -lt 1 -or $Subtitle -notmatch '^\s*\d{4}\s*$')) { throw 'ANNIVERSARY requires -Title (the film, album or moment), -Age (how many years ago) and -Subtitle (the year, e.g. ''1994'').' }
if ($ImageStyle -eq 'MEMORIAL' -and -not $LifeYears) { throw 'MEMORIAL requires -LifeYears.' }
if ($LayoutId -eq 'L23' -and $Age -lt 1 -and -not $LifeYears) { throw 'L23 requires -LifeYears for someone who has died, or -Age for a living person.' }
if ($ImageStyle -eq 'HEADLINE' -and [string]::IsNullOrWhiteSpace(($Lines -join '') + $Text)) { throw 'HEADLINE requires -Lines or -Text.' }
if ($LayoutId -eq 'L18') {
  if ($CellNames.Count -ne 4 -and $CellNames.Count -ne 8) { throw "L18 requires 4 (or 8) -CellNames (received $($CellNames.Count))." }
  if ($RowLabels.Count -ne 2) { throw "L18 requires 2 -RowLabels, e.g. '1989','2026'." }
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

# Subject boxes, one per photo. A crop that would cut the subject, or a photo too small for its cell, is recorded
# here and refused before anything is saved, so the fix is a better photo rather than a damaged one.
$maxUpscale = 1.25
$photoProblems = [System.Collections.Generic.List[string]]::new()
$placedSubjects = [System.Collections.Generic.List[object]]::new()
$subjectOf = @()
if (-not [string]::IsNullOrWhiteSpace($SubjectBoxes)) {
  $inv = [Globalization.CultureInfo]::InvariantCulture
  foreach ($part in $SubjectBoxes.Split(';')) {
    if ([string]::IsNullOrWhiteSpace($part)) { continue }
    $v = @($part.Split(',') | ForEach-Object { [double]::Parse($_.Trim(), $inv) })
    if ($v.Count -ne 4 -or $v[2] -le 0 -or $v[3] -le 0 -or $v[0] -lt 0 -or $v[1] -lt 0 -or ($v[0] + $v[2]) -gt 1.001 -or ($v[1] + $v[3]) -gt 1.001) {
      throw "SubjectBoxes '$part' must be x,y,w,h as 0-1 fractions of the source photo."
    }
    $subjectOf += , $v
  }
}
if ($subjectOf.Count -ne $Photos.Count) {
  throw "Pass -SubjectBoxes with one x,y,w,h box per photo ($($Photos.Count) needed, $($subjectOf.Count) given), separated by ';'. Look at each photo and box the head and shoulders of everyone who matters."
}
$photoCursor = @{}
function Assert-PhotosUsable([double]$textTop = 1350.0) {
  # Faces (the upper 60% of the box) must stay above the lettering.
  foreach ($s in $placedSubjects) {
    if (($s.Top + 0.6 * $s.Height) -gt ($textTop + 4.0) -and $s.Top -lt 1350.0 -and $s.CellBottom -gt $textTop) {
      $photoProblems.Add("Photo $($s.Index): the face would sit under the text. Use a photo with more room below the shoulders.")
    }
  }
  if ($photoProblems.Count -gt 0) { throw ('Photos refused, nothing was saved. ' + (@($photoProblems | Select-Object -Unique) -join ' ')) }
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

    # The same file may fill two cells: take its boxes in panel order.
    $from = if ($photoCursor.ContainsKey($photoPath)) { $photoCursor[$photoPath] + 1 } else { 0 }
    $at = [Array]::IndexOf($Photos, $photoPath, $from)
    if ($at -lt 0) { $at = [Array]::IndexOf($Photos, $photoPath) }
    $photoCursor[$photoPath] = $at
    $box = $subjectOf[$at]
    $bx = $box[0] * $sw; $by = $box[1] * $sh; $bw = $box[2] * $sw; $bh = $box[3] * $sh
    $label = "Photo $($at + 1) ($(Split-Path -Leaf $photoPath))"
    if ($scale -gt $maxUpscale) {
      $photoProblems.Add("${label}: $([int]$sw)x$([int]$sh) is too small for its $([int]$w)x$([int]$h) cell and would look soft. Find a larger original (at least $([int][Math]::Ceiling($w / $maxUpscale))x$([int][Math]::Ceiling($h / $maxUpscale)) after cropping).")
    }
    if ($bw -gt ($cw * 1.001) -or $bh -gt ($ch * 1.001)) {
      $photoProblems.Add("${label}: the subject does not fit its $([int]$w)x$([int]$h) cell without being cut. Use another photo of the same moment that is $(if ($bw -gt $cw) { 'narrower (people closer together)' } else { 'framed wider' }).")
    } else {
      # Centre the subject across, keep a little air above the head, never leave the box or the photo.
      $sx = [Math]::Max($bx + $bw - $cw, [Math]::Min($bx, $bx + $bw / 2.0 - $cw / 2.0))
      $sx = [Math]::Max(0.0, [Math]::Min($sx, $sw - $cw))
      $sy = [Math]::Max($by + $bh - $ch, [Math]::Min($by, $by - 0.07 * $ch))
      $sy = [Math]::Max(0.0, [Math]::Min($sy, $sh - $ch))
    }
    $placedSubjects.Add([pscustomobject]@{ Index = $at + 1; Top = $y + ($by - $sy) * $scale; Height = $bh * $scale; CellBottom = $y + $h })

    $attr = [ImageAttributes]::new()
    try {
      $attr.SetWrapMode([WrapMode]::TileFlipXY)
      if ($ImageStyle -eq 'MEMORIAL') {
        # Quieter colour for a remembrance: 62% saturation.
        $k = 0.62; $lr = 0.213 * (1 - $k); $lg = 0.715 * (1 - $k); $lb = 0.072 * (1 - $k)
        $cm = [ColorMatrix]::new()
        $cm.Matrix00 = $lr + $k; $cm.Matrix01 = $lr; $cm.Matrix02 = $lr
        $cm.Matrix10 = $lg; $cm.Matrix11 = $lg + $k; $cm.Matrix12 = $lg
        $cm.Matrix20 = $lb; $cm.Matrix21 = $lb; $cm.Matrix22 = $lb + $k
        $attr.SetColorMatrix($cm)
      }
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

# Shared text scrim, exact 2.5x of Add-TranslucentFade in generate-layout-preview-pngs.ps1.
# fullY is the top of the text block (zone = 1350 - fullY). Like a natural shadow: below
# solidY (0.06 zone above the text) it darkens from 88% to 96% at the bottom; above it the shadow
# fades out softly as 225 * exp(-(d / 0.36 zone)^1.4), so there is no visible top edge and faces,
# shoulders and props above the text stay clear. startY/midAlpha/botAlpha are kept for older calls.
function Add-TranslucentBottomFade([Graphics]$gfx, [int]$startY = 800, [int]$fullY = 1025, [int]$midAlpha = 230, [int]$botAlpha = 245) {
  $prev = $gfx.SmoothingMode
  $gfx.SmoothingMode = 'None'
  $zone = [double](1350 - $fullY)
  $solidY = $fullY - 0.06 * $zone
  $sigma = [Math]::Max(1.0, 0.36 * $zone)
  for ($y = 0; $y -lt 1350; $y++) {
    if ($y -ge $solidY) {
      $t = ($y - $solidY) / [Math]::Max(1.0, (1350 - $solidY))
      $a = [int][Math]::Round(225 + (245 - 225) * $t)
    } else {
      $a = [int][Math]::Round(225 * [Math]::Exp(-[Math]::Pow(($solidY - $y) / $sigma, 1.4)))
    }
    if ($a -lt 1) { continue }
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
# Every layout letters in Archivo Black with 1% tracking, the L16 lettering, unless a call passes another family.
function Add-CenteredLine([Graphics]$gfx, [string]$str, [float]$y, [float]$size, [Brush]$brush, [float]$x = 540.0, [float]$maxWidth = 990.0, [double]$tracking = 0.01, [switch]$Italic, $family = $archivoFace) {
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

function Get-LabelWidth([Graphics]$gfx, [string]$str, [float]$size, [double]$tracking = 0.01, $family = $archivoFace) {
  $glyphs = [GraphicsPath]::new()
  $fmt = [StringFormat]::GenericTypographic
  $fmt.FormatFlags = $fmt.FormatFlags -bor [StringFormatFlags]::MeasureTrailingSpaces
  $style = if ($family.Name -match 'Archivo|Impact') { [FontStyle]::Regular } else { [FontStyle]::Bold }
  $font = [Font]::new($family, $size, $style, [GraphicsUnit]::Pixel)
  try {
    $cursor = 0.0
    foreach ($letter in $str.ToUpperInvariant().ToCharArray()) {
      $ch = [string]$letter
      $glyphs.AddString($ch, $family, [int]$style, $size, [PointF]::new([float]$cursor, 0.0), $fmt)
      $cursor += $gfx.MeasureString($ch, $font, [PointF]::Empty, $fmt).Width + ($size * $tracking)
    }
    return [double]$glyphs.GetBounds().Width
  } finally { $glyphs.Dispose(); $fmt.Dispose(); $font.Dispose() }
}

# Size for one cell label so it stays on one line: the standard size, or a little smaller for a longer label,
# but never below 75% of it. A label that would need more is rejected so the caller passes a shorter form
# instead of a tiny or wrapped label. Labels of the same row are checked before anything is drawn.
function Get-LabelSize([Graphics]$gfx, [string]$label, [float]$size, [float]$maxWidth, [string]$what, [int]$maxChars, [double]$tracking = 0.01) {
  if ([string]::IsNullOrWhiteSpace($label)) { return [float]$size }
  $w = Get-LabelWidth $gfx $label.Trim() $size $tracking
  $fit = if ($w -gt 0) { [Math]::Min(1.0, $maxWidth / $w) } else { 1.0 }
  if ($fit -lt 0.75) { throw "$what '$($label.Trim())' is too long for one line at the standard size: use a shorter form of about $maxChars characters or fewer." }
  return [float]($size * $fit)
}
function Assert-RowFits([Graphics]$gfx, [string[]]$labels, [float]$size, [float]$maxWidth, [string]$what, [int]$maxChars) {
  foreach ($label in $labels) { [void](Get-LabelSize $gfx $label $size $maxWidth $what $maxChars) }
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

# Soft dark fade at the bottom of one grid cell so its labels stay readable (L17/L18).
function Add-CellFade([Graphics]$gfx, [float]$x, [float]$y, [float]$w, [float]$h, [int]$maxAlpha = 215) {
  $prev = $gfx.SmoothingMode
  $gfx.SmoothingMode = 'None'
  $rows = if ($y + $h -ge 1344) { [int][Math]::Ceiling(1350 - $y) } else { [int]$h }
  for ($k = 0; $k -lt $rows; $k++) {
    $t = [Math]::Min(1.0, $k / [double][Math]::Max(1, $h))
    $a = [int][Math]::Round($maxAlpha * (($t * $t) * (3.0 - 2.0 * $t)))
    $br = [SolidBrush]::new([Color]::FromArgb($a, 0, 0, 0))
    $gfx.FillRectangle($br, $x, $y + $k, $w, 1)
    $br.Dispose()
  }
  $gfx.SmoothingMode = $prev
}

# Headline band text for group layouts: up to 2 lines centred on centerY, last line gold unless -HighlightLines says otherwise.
function Add-BandLines([Graphics]$gfx, [string[]]$bandLines, [float]$centerY, [float]$bandHeight) {
  $active = @($bandLines | Select-Object -First 2)
  if ($active.Count -eq 0) { throw 'L17/L18 require a headline: pass -Lines or -Text (1-2 lines).' }
  $base = if ($active.Count -eq 1) { [Math]::Min(80.0, $bandHeight * 0.38) } else { [Math]::Min(62.5, $bandHeight * 0.27) }
  $size = Get-UniformBlockSize -gfx $gfx -blockLines $active -baseSize $base -maxWidth 980.0 -tracking 0.01 -family $archivoFace
  $step = $size * 1.24
  $first = $centerY - (($active.Count - 1) * $step / 2.0)
  $hi = if ($HighlightLines.Count -gt 0) { $HighlightLines } else { @($active.Count) }
  for ($i = 0; $i -lt $active.Count; $i++) {
    $br = if ($hi -contains ($i + 1)) { $gold } else { [Brushes]::White }
    Add-CenteredLine -gfx $gfx -str $active[$i] -y ($first + $i * $step) -size $size -brush $br -x 540.0 -maxWidth 980.0 -tracking 0.01 -family $archivoFace
  }
}

# One line where the characters of any -HighlightWords phrase print in gold and the rest in white.
function Add-MixedLine([Graphics]$gfx, [string]$str, [float]$y, [float]$size, [string[]]$phrases, [float]$x = 540.0, [float]$maxWidth = 960.0, [double]$tracking = 0.01) {
  if ([string]::IsNullOrWhiteSpace($str)) { return }
  $upper = $str.ToUpperInvariant()
  $mask = New-Object bool[] $upper.Length
  foreach ($ph in $phrases) {
    $p = ([string]$ph).Trim().ToUpperInvariant()
    if ($p.Length -eq 0) { continue }
    $at = $upper.IndexOf($p)
    while ($at -ge 0) { for ($k = $at; $k -lt $at + $p.Length; $k++) { $mask[$k] = $true }; $at = $upper.IndexOf($p, $at + $p.Length) }
  }
  $white = [GraphicsPath]::new(); $goldPath = [GraphicsPath]::new(); $all = [GraphicsPath]::new()
  $fmt = [StringFormat]::GenericTypographic
  $font = [Font]::new($archivoFace, $size, [FontStyle]::Regular, [GraphicsUnit]::Pixel)
  try {
    $fmt.FormatFlags = $fmt.FormatFlags -bor [StringFormatFlags]::MeasureTrailingSpaces
    $cursor = 0.0
    for ($k = 0; $k -lt $upper.Length; $k++) {
      $ch = [string]$upper[$k]
      $target = if ($mask[$k]) { $goldPath } else { $white }
      $target.AddString($ch, $archivoFace, [int][FontStyle]::Regular, $size, [PointF]::new([float]$cursor, 0.0), $fmt)
      $all.AddString($ch, $archivoFace, [int][FontStyle]::Regular, $size, [PointF]::new([float]$cursor, 0.0), $fmt)
      $cursor += $gfx.MeasureString($ch, $font, [PointF]::Empty, $fmt).Width + ($size * $tracking)
    }
    $box = $all.GetBounds()
    if ($box.Width -le 0.01) { return }
    $fit = [Math]::Min(1.0, $maxWidth / $box.Width)
    $state = $gfx.Save()
    $gfx.TranslateTransform($x, $y)
    $gfx.ScaleTransform([float]$fit, [float]$fit)
    $gfx.TranslateTransform(-$box.X - ($box.Width / 2.0), -$box.Y - ($box.Height / 2.0))
    $gfx.FillPath([Brushes]::White, $white)
    $gfx.FillPath($gold, $goldPath)
    $gfx.Restore($state)
  } finally { $white.Dispose(); $goldPath.Dispose(); $all.Dispose(); $fmt.Dispose(); $font.Dispose() }
}

function New-RoundRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = [GraphicsPath]::new()
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90); $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90); $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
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
  # First pass only checks, so a refused photo never leaves half an album behind.
  foreach ($save in @($false, $true)) {
  $photoCursor.Clear(); $placedSubjects.Clear()
  if ($save) { Assert-PhotosUsable }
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
      if ($save) { Save-PngAtomically $card (Join-Path $outDir $fileName) }
    } finally {
      $gfx.Dispose()
      $card.Dispose()
    }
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
$cream = [SolidBrush]::new([Color]::FromArgb(243, 233, 212))
$softGold = [SolidBrush]::new([Color]::FromArgb(216, 192, 142))
$silver = [SolidBrush]::new([Color]::FromArgb(196, 198, 202))
$textTop = 1350.0

function Get-Ordinal([int]$n) {
  if (($n % 100) -in 11..13) { return 'TH' }
  switch ($n % 10) { 1 { 'ST' } 2 { 'ND' } 3 { 'RD' } default { 'TH' } }
}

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
        Add-CenteredLine -gfx $g -str ([string][char](65 + $i)) -y ($ty + 400.0) -size 42.5 -brush ([Brushes]::White) -x ($tx + 47.5) -maxWidth 60.0 -family $archivoFace
      }
    }
    'L17' {
      # 2 rows x 3 portraits (360x540 each) above a 270px headline band; exact 2.5x of the L17 preview.
      $seam = [SolidBrush]::new([Color]::FromArgb(18, 18, 20))
      try {
        $g.FillRectangle($seam, 0, 0, 1080, 1350)
        for ($i = 0; $i -lt 6; $i++) {
          $cx = 360.0 * ($i % 3); $cy = 540.0 * [Math]::Floor($i / 3)
          Draw-CoverImage $g $Photos[$i] ($cx + 2.5) ($cy + 2.5) 355.0 535.0 (Get-FocusValue $FocusX $i 0.5) (Get-FocusValue $FocusY $i 0.12)
          Add-CellFade $g ($cx + 2.5) ($cy + 300.0) 355.0 237.5
          Add-CenteredLine -gfx $g -str $CellNames[$i] -y ($cy + 403.8) -size 40.0 -brush ([Brushes]::White) -x ($cx + 180.0) -maxWidth 330.0 -tracking 0.01 -family $archivoFace
          if ($CellRoles.Count -gt $i) { Add-CenteredLine -gfx $g -str $CellRoles[$i] -y ($cy + 451.3) -size 25.0 -brush ([Brushes]::White) -x ($cx + 180.0) -maxWidth 330.0 -family $archivoFace }
          if ($CellNotes.Count -gt $i) { Add-CenteredLine -gfx $g -str $CellNotes[$i] -y ($cy + 491.3) -size 32.5 -brush $gold -x ($cx + 180.0) -maxWidth 330.0 -tracking 0.01 -family $archivoFace }
        }
        $g.FillRectangle($seam, 0, 1080, 1080, 270)
        Add-BandLines $g $resolvedLines 1215.0 255.0
      } finally { $seam.Dispose() }
    }
    'L18' {
      # Top row archival, bottom row recent (4 x 270px cells each), 280px band between; exact 2.5x of the L18 preview.
      $seam = [SolidBrush]::new([Color]::FromArgb(18, 18, 20))
      try {
        $g.FillRectangle($seam, 0, 0, 1080, 1350)
        for ($i = 0; $i -lt 8; $i++) {
          $row = [int][Math]::Floor($i / 4); $col = $i % 4
          $cx = 270.0 * $col; $cy = if ($row -eq 0) { 0.0 } else { 815.0 }
          Draw-CoverImage $g $Photos[$i] ($cx + 2.5) ($cy + 2.5) 265.0 530.0 (Get-FocusValue $FocusX $i 0.5) (Get-FocusValue $FocusY $i 0.12)
          Add-CellFade $g ($cx + 2.5) ($cy + 320.0) 265.0 212.5
          $name = if ($CellNames.Count -eq 8) { $CellNames[$i] } else { $CellNames[$col] }
          Add-CenteredLine -gfx $g -str $name -y ($cy + 436.2) -size 30.0 -brush ([Brushes]::White) -x ($cx + 135.0) -maxWidth 245.0 -tracking 0.01 -family $archivoFace
          if ($CellNotes.Count -gt $i) { Add-CenteredLine -gfx $g -str $CellNotes[$i] -y ($cy + 483.7) -size 40.0 -brush $gold -x ($cx + 135.0) -maxWidth 245.0 -tracking 0.01 -family $archivoFace }
        }
        foreach ($r in 0..1) {
          $ty = if ($r -eq 0) { 17.5 } else { 832.5 }
          $g.FillRectangle($seam, 17.5, $ty, 140.0, 55.0)
          Add-CenteredLine -gfx $g -str $RowLabels[$r] -y ($ty + 27.5) -size 35.0 -brush $gold -x 87.5 -maxWidth 125.0 -tracking 0.01 -family $archivoFace
        }
        # Band matches the L18 preview: title in large gold, the gap line ("N YEARS LATER") smaller in white.
        # Leading follows L11/L16: centre-to-centre step = 1.24 x size, averaged over the two sizes (0.62 x (65 + 45)).
        $band = @($resolvedLines | Select-Object -First 2)
        if ($band.Count -eq 0) { throw 'L17/L18 require a headline: pass -Lines or -Text (1-2 lines).' }
        $hi = if ($HighlightLines.Count -gt 0) { $HighlightLines } else { @(1) }
        if ($band.Count -eq 1) {
          Add-CenteredLine -gfx $g -str $band[0] -y 675.0 -size 65.0 -brush $(if ($hi -contains 1) { $gold } else { [Brushes]::White }) -x 540.0 -maxWidth 980.0 -tracking 0.01 -family $archivoFace
        } else {
          Add-CenteredLine -gfx $g -str $band[0] -y 644.6 -size 65.0 -brush $(if ($hi -contains 1) { $gold } else { [Brushes]::White }) -x 540.0 -maxWidth 980.0 -tracking 0.01 -family $archivoFace
          Add-CenteredLine -gfx $g -str $band[1] -y 712.8 -size 45.0 -brush $(if ($hi -contains 2) { $gold } else { [Brushes]::White }) -x 540.0 -maxWidth 980.0 -tracking 0.01 -family $archivoFace
        }
      } finally { $seam.Dispose() }
    }
    'L19' {
      # Centre portrait column (410px) with two role stills on each side (330 x 672.5), labelled title + year.
      $seam = [SolidBrush]::new([Color]::FromArgb(18, 18, 20))
      try {
        $g.FillRectangle($seam, 0, 0, 1080, 1350)
        Draw-CoverImage $g $Photos[0] 335.0 0.0 410.0 1350.0 (Get-FocusValue $FocusX 0 0.5) (Get-FocusValue $FocusY 0 0.12)
        $cells = @(@(0.0, 0.0), @(0.0, 677.5), @(750.0, 0.0), @(750.0, 677.5))
        Assert-RowFits $g $CellNames 36.0 300.0 'L19 -CellNames' 14
        Assert-RowFits $g $CellNotes 34.0 300.0 'L19 -CellNotes' 14
        for ($i = 0; $i -lt 4; $i++) {
          $cx = $cells[$i][0]; $cy = $cells[$i][1]
          Draw-CoverImage $g $Photos[$i + 1] $cx $cy 330.0 672.5 (Get-FocusValue $FocusX ($i + 1) 0.5) (Get-FocusValue $FocusY ($i + 1) 0.12)
          Add-CellFade $g $cx ($cy + 420.0) 330.0 252.5 225
          Add-CenteredLine -gfx $g -str $CellNames[$i] -y ($cy + 583.3) -size (Get-LabelSize $g $CellNames[$i] 36.0 300.0 'L19 -CellNames' 14) -brush ([Brushes]::White) -x ($cx + 165.0) -maxWidth 300.0 -tracking 0.01 -family $archivoFace
          Add-CenteredLine -gfx $g -str $CellNotes[$i] -y ($cy + 625.8) -size (Get-LabelSize $g $CellNotes[$i] 34.0 300.0 'L19 -CellNotes' 14) -brush $gold -x ($cx + 165.0) -maxWidth 300.0 -tracking 0.01 -family $archivoFace
        }
      } finally { $seam.Dispose() }
    }
    'L20' {
      # 3 x 3 role stills (355 x 445 inside 360 x 450 cells), labelled title, year (gold) and character.
      $seam = [SolidBrush]::new([Color]::FromArgb(18, 18, 20))
      try {
        $g.FillRectangle($seam, 0, 0, 1080, 1350)
        Assert-RowFits $g $CellNames 30.0 325.0 'L20 -CellNames' 19
        Assert-RowFits $g $CellNotes 28.0 325.0 'L20 -CellNotes' 19
        Assert-RowFits $g $CellRoles 22.0 325.0 'L20 -CellRoles' 25
        for ($i = 0; $i -lt 9; $i++) {
          $cx = 360.0 * ($i % 3); $cy = 450.0 * [Math]::Floor($i / 3)
          Draw-CoverImage $g $Photos[$i] ($cx + 2.5) ($cy + 2.5) 355.0 445.0 (Get-FocusValue $FocusX $i 0.5) (Get-FocusValue $FocusY $i 0.12)
          Add-CellFade $g ($cx + 2.5) ($cy + 235.0) 355.0 212.5 225
          Add-CenteredLine -gfx $g -str $CellNames[$i] -y ($cy + 339.9) -size (Get-LabelSize $g $CellNames[$i] 30.0 325.0 'L20 -CellNames' 19) -brush ([Brushes]::White) -x ($cx + 180.0) -maxWidth 325.0 -tracking 0.01 -family $archivoFace
          Add-CenteredLine -gfx $g -str $CellNotes[$i] -y ($cy + 372.9) -size (Get-LabelSize $g $CellNotes[$i] 28.0 325.0 'L20 -CellNotes' 19) -brush $gold -x ($cx + 180.0) -maxWidth 325.0 -tracking 0.01 -family $archivoFace
          if ($CellRoles.Count -gt $i) { Add-CenteredLine -gfx $g -str $CellRoles[$i] -y ($cy + 404.9) -size (Get-LabelSize $g $CellRoles[$i] 22.0 325.0 'L20 -CellRoles' 25) -brush ([Brushes]::White) -x ($cx + 180.0) -maxWidth 325.0 -family $archivoFace }
        }
      } finally { $seam.Dispose() }
    }
    'L21' {
      # 2 x 2 portraits of one person; an AGE block top right and a gold year pill at the bottom of each cell.
      $seam = [SolidBrush]::new([Color]::FromArgb(18, 18, 20))
      $shade = [SolidBrush]::new([Color]::FromArgb(150, 0, 0, 0))
      try {
        $g.FillRectangle($seam, 0, 0, 1080, 1350)
        for ($i = 0; $i -lt 4; $i++) {
          $cx = 540.0 * ($i % 2); $cy = 675.0 * [Math]::Floor($i / 2)
          Draw-CoverImage $g $Photos[$i] ($cx + 2.5) ($cy + 2.5) 535.0 670.0 (Get-FocusValue $FocusX $i 0.5) (Get-FocusValue $FocusY $i 0.12)
          $box = New-RoundRect ($cx + 395.0) ($cy + 25.0) 115.0 110.0 18.0
          $g.FillPath($shade, $box); $box.Dispose()
          Add-CenteredLine -gfx $g -str 'AGE' -y ($cy + 50.0) -size 22.0 -brush ([Brushes]::White) -x ($cx + 452.5) -maxWidth 95.0 -tracking 0.02 -family $archivoFace
          Add-CenteredLine -gfx $g -str $CellNotes[$i] -y ($cy + 97.5) -size 54.0 -brush ([Brushes]::White) -x ($cx + 452.5) -maxWidth 95.0 -tracking 0.01 -family $archivoFace
          $pill = New-RoundRect ($cx + 177.5) ($cy + 577.5) 185.0 60.0 30.0
          $g.FillPath($gold, $pill); $pill.Dispose()
          Add-CenteredLine -gfx $g -str $CellRoles[$i] -y ($cy + 607.5) -size 36.0 -brush $ink -x ($cx + 270.0) -maxWidth 160.0 -tracking 0.01 -family $archivoFace
        }
      } finally { $seam.Dispose(); $shade.Dispose() }
    }
    'L22' {
      # Title band (230px) above six then-now pairs in 3 columns x 2 rows (360 x 557.5 each).
      $seam = [SolidBrush]::new([Color]::FromArgb(18, 18, 20))
      $rip = [SolidBrush]::new([Color]::FromArgb(204, 24, 30))
      try {
        $g.FillRectangle($seam, 0, 0, 1080, 1350)
        $band = @($resolvedLines | Select-Object -First 2)
        if ($band.Count -eq 0) { throw 'L22 requires -Lines: the title with its year, then the THEN VS NOW line.' }
        Add-CenteredLine -gfx $g -str $band[0] -y $(if ($band.Count -eq 1) { 115.0 } else { 82.5 }) -size 70.0 -brush $gold -x 540.0 -maxWidth 1000.0 -tracking 0.01 -family $archivoFace
        if ($band.Count -gt 1) { Add-CenteredLine -gfx $g -str $band[1] -y 167.5 -size 45.0 -brush ([Brushes]::White) -x 540.0 -maxWidth 1000.0 -tracking 0.01 -family $archivoFace }
        Assert-RowFits $g $CellNames 30.0 340.0 'L22 -CellNames' 20
        Assert-RowFits $g $CellRoles 26.0 165.0 'L22 -CellRoles' 13
        Assert-RowFits $g $CellNotes 26.0 165.0 'L22 -CellNotes' 13
        for ($i = 0; $i -lt 6; $i++) {
          $cx = 360.0 * ($i % 3); $cy = 235.0 + 557.5 * [Math]::Floor($i / 3)
          foreach ($half in 0..1) {
            $px = $cx + 2.5 + 177.5 * $half
            Draw-CoverImage $g $Photos[$i * 2 + $half] $px ($cy + 2.5) 175.0 400.0 (Get-FocusValue $FocusX ($i * 2 + $half) 0.5) (Get-FocusValue $FocusY ($i * 2 + $half) 0.12)
            $g.FillRectangle($gold, $px, ($cy + 2.5), 175.0, 45.0)
            Add-CenteredLine -gfx $g -str $(if ($half -eq 0) { 'THEN' } else { 'NOW' }) -y ($cy + 25.0) -size 30.0 -brush $ink -x ($px + 87.5) -maxWidth 160.0 -tracking 0.02 -family $archivoFace
          }
          Add-CenteredLine -gfx $g -str $CellNames[$i] -y ($cy + 461.0) -size (Get-LabelSize $g $CellNames[$i] 30.0 340.0 'L22 -CellNames' 20) -brush ([Brushes]::White) -x ($cx + 180.0) -maxWidth 340.0 -tracking 0.01 -family $archivoFace
          Add-CenteredLine -gfx $g -str $CellRoles[$i] -y ($cy + 508.5) -size (Get-LabelSize $g $CellRoles[$i] 26.0 165.0 'L22 -CellRoles' 13) -brush $gold -x ($cx + 90.0) -maxWidth 165.0 -tracking 0.01 -family $archivoFace
          $nowBrush = if ($CellNotes[$i] -match '^\s*RIP') { $rip } else { $gold }
          Add-CenteredLine -gfx $g -str $CellNotes[$i] -y ($cy + 508.5) -size (Get-LabelSize $g $CellNotes[$i] 26.0 165.0 'L22 -CellNotes' 13) -brush $nowBrush -x ($cx + 270.0) -maxWidth 165.0 -tracking 0.01 -family $archivoFace
        }
      } finally { $seam.Dispose(); $rip.Dispose() }
    }
    'L23' {
      # A life in pictures: one large portrait, the name, then three dated moments. The year labels keep the same
      # bottom margin as the last L20 label (37px).
      $seam = [SolidBrush]::new([Color]::FromArgb(14, 14, 16))
      $strip = 950.0
      try {
        $g.FillRectangle($seam, 0, 0, 1080, 1350)
        Draw-CoverImage $g $Photos[0] 0 0 1080 ($strip - 2.5)
        $prev = $g.SmoothingMode; $g.SmoothingMode = 'None'
        for ($y = 560; $y -lt [int]$strip; $y++) {
          $t = ($y - 560) / ($strip - 560.0); $a = [int][Math]::Round(252 * [Math]::Min(1.0, 1.35 * $t * $t * (3.0 - 2.0 * $t)))
          $br = [SolidBrush]::new([Color]::FromArgb($a, 14, 14, 16)); $g.FillRectangle($br, -2, $y, 1084, 1); $br.Dispose()
        }
        $g.SmoothingMode = $prev
        $nameSize = Get-UniformBlockSize -gfx $g -blockLines @($PersonName) -baseSize 92.0 -maxWidth 960.0
        $second = if ($LifeYears) { ($LifeYears -replace '\s*-\s*', " $([char]0x2013) ").Trim() } else { "HAPPY $Age$(Get-Ordinal $Age) BIRTHDAY" }
        $textTop = 825.0 - 0.37 * $nameSize
        Add-CenteredLine -gfx $g -str $PersonName -y 825.0 -size $nameSize -brush $(if ($LifeYears) { $cream } else { [Brushes]::White }) -maxWidth 960.0
        Add-CenteredLine -gfx $g -str $second -y 899.0 -size 42.0 -brush $(if ($LifeYears) { $softGold } else { $gold }) -maxWidth 960.0 -tracking 0.08
        # The strip starts from solid dark, runs edge to edge and shares one fade across its full width, seams included.
        $prev = $g.SmoothingMode; $g.SmoothingMode = 'None'
        $g.FillRectangle($seam, -2, [int]$strip, 1084, 402)
        $cellX = @(0.0, 362.0, 723.0); $cellW = @(358.0, 357.0, 357.0)
        for ($i = 0; $i -lt 3; $i++) { Draw-CoverImage $g $Photos[$i + 1] $cellX[$i] $strip $cellW[$i] (1350.0 - $strip) }
        foreach ($gap in 358, 719) { $g.FillRectangle($seam, $gap, [int]$strip, 4, 402) }
        for ($y = 1090; $y -lt 1350; $y++) {
          $t = [Math]::Min(1.0, ($y - 1090) / 160.0); $a = [int][Math]::Round(240 * $t * $t * (3.0 - 2.0 * $t))
          $br = [SolidBrush]::new([Color]::FromArgb($a, 0, 0, 0)); $g.FillRectangle($br, -2, $y, 1084, 1); $br.Dispose()
        }
        $g.SmoothingMode = $prev
        for ($i = 0; $i -lt 3; $i++) {
          $noteSize = Get-LabelSize $g $CellNotes[$i] 38.0 325.0 'L23 -CellNotes' 12
          Add-CenteredLine -gfx $g -str $CellNotes[$i] -y (1313.0 - 0.37 * $noteSize) -size $noteSize -brush $gold -x ($cellX[$i] + $cellW[$i] / 2.0) -maxWidth 325.0
        }
        # The small photos carry only a year at their foot; the name is what the large face must stay clear of.
        $big = $placedSubjects[0]; $placedSubjects.Clear(); $placedSubjects.Add($big)
      } finally { $seam.Dispose() }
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

    'SIGN' {
      # Lettering on a real or AI-generated blank sign: Archivo Black ink like L16, final line red (QUESTION colours),
      # one uniform size that fills 92% of the sign width and 80% of its height, 1.24x leading, centred in the sign.
      if ($SignBox.Count -ne 4) { throw 'SIGN requires -SignBox x,y,width,height of the blank sign on the 1080x1350 canvas.' }
      if ($resolvedLines.Count -eq 0) { throw 'SIGN requires -Lines or -Text.' }
      $n = [Math]::Min($resolvedLines.Count, 4)
      $active = @($resolvedLines[0..($n - 1)])
      $sx = [double]$SignBox[0]; $sy = [double]$SignBox[1]; $sw = [double]$SignBox[2]; $sh = [double]$SignBox[3]
      $size = Get-UniformBlockSize -gfx $g -blockLines $active -baseSize 100.0 -maxWidth ([float]($sw * 0.92)) -tracking 0.01 -family $archivoFace
      $maxByHeight = ($sh * 0.80) / ((($n - 1) * 1.24) + 0.74)
      if ($size -gt $maxByHeight) { $size = [float]$maxByHeight }
      $step = $size * 1.24
      $first = ($sy + $sh / 2.0) - (($n - 1) * $step / 2.0)
      $hi = if ($HighlightLines.Count -gt 0) { $HighlightLines } else { @($n) }
      for ($i = 0; $i -lt $n; $i++) {
        $br = if ($hi -contains ($i + 1)) { $accentRed } else { $ink }
        Add-CenteredLine -gfx $g -str $active[$i] -y ($first + $i * $step) -size $size -brush $br -x ([float]($sx + $sw / 2.0)) -maxWidth ([float]($sw * 0.92)) -tracking 0.01 -family $archivoFace
      }
    }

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
      $textTop = $headerY - 50.0

      $fadeStart = [int]([Math]::Round(($headerY / 2.5) - 74.0) * 2.5)
      $fadeFull = [int]([Math]::Round(($headerY / 2.5) + 16.0) * 2.5)
      Add-TranslucentBottomFade $g $fadeStart $fadeFull 210 236

      $barY = [float]([Math]::Round($headerY / 2.5) * 2.5)
      $g.FillRectangle([Brushes]::Crimson, 170.0, $barY, 295.0, 5.0)
      $g.FillRectangle([Brushes]::Crimson, 615.0, $barY, 295.0, 5.0)
      Add-CenteredLine -gfx $g -str ([string][char]0x201D) -y $headerY -size 140.0 -brush ([Brushes]::Crimson) -x 540.0 -maxWidth 100.0 -family $archivoFace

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

    'HEADLINE' {
      if ($resolvedLines.Count -eq 0) { throw 'HEADLINE requires -Lines or -Text.' }
      $n = [Math]::Min($resolvedLines.Count, 4)
      $activeLines = @($resolvedLines[0..($n - 1)])
      $baseSize = if ($n -le 2) { 72.5 } elseif ($n -eq 3) { 67.5 } else { 58.0 }
      $size = Get-UniformBlockSize -gfx $g -blockLines $activeLines -baseSize $baseSize -maxWidth 960.0 -tracking 0.01 -family $archivoFace
      $step = $size * 1.24
      $halfCap = $size * 0.37
      $bottomSafe = if ($n -le 2) { 105.0 } else { 95.0 }
      $lastY = 1350.0 - $bottomSafe - $halfCap
      $firstY = $lastY - (($n - 1) * $step)
      $topEdge = $firstY - $halfCap
      $textTop = $topEdge
      Add-TranslucentBottomFade $g 0 ([int]([Math]::Round($topEdge / 2.5) * 2.5)) 210 236
      for ($i = 0; $i -lt $n; $i++) {
        Add-MixedLine -gfx $g -str $activeLines[$i] -y ($firstY + $i * $step) -size $size -phrases $HighlightWords -x 540.0 -maxWidth 960.0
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
      $textTop = $topEdge

      $fadeStart = [int]([Math]::Round(($topEdge / 2.5) - 86.0) * 2.5)
      $fadeFull = [int]([Math]::Round($topEdge / 2.5) * 2.5)
      Add-TranslucentBottomFade $g $fadeStart $fadeFull 210 236

      for ($i = 0; $i -lt $n; $i++) {
        $br = if ($hi -contains ($i + 1)) { $gold } else { [Brushes]::White }
        Add-CenteredLine -gfx $g -str $activeLines[$i] -y ($firstY + $i * $step) -size $size -brush $br -x 540.0 -maxWidth 960.0 -tracking 0.01 -family $archivoFace
      }
    }

    'BIRTHDAY' {
      # A living person: the age is the picture's second subject. Bottom edge as L20 (37px).
      $nameSize = Get-UniformBlockSize -gfx $g -blockLines @($PersonName) -baseSize 72.0 -maxWidth 960.0
      $nameY = 1313.0 - 0.37 * $nameSize
      $wordY = $nameY - 0.37 * $nameSize - 28.0 - 19.0
      $ageY = $wordY - 19.0 - 26.0 - 81.0
      $topY = $ageY - 81.0 - 26.0 - 19.0
      $textTop = $topY - 19.0
      Add-TranslucentBottomFade $g 0 ([int]$textTop)
      Add-CenteredLine -gfx $g -str $(if ($Belated) { 'HAPPY BELATED' } else { 'HAPPY' }) -y $topY -size 52.0 -brush ([Brushes]::White) -tracking 0.2
      $num = [string]$Age; $suf = Get-Ordinal $Age
      $nw = Get-LabelWidth $g $num 220.0; $sfw = Get-LabelWidth $g $suf 66.0
      $left = 540.0 - ($nw + 12.0 + $sfw) / 2.0
      Add-CenteredLine -gfx $g -str $num -y $ageY -size 220.0 -brush $gold -x ($left + $nw / 2.0)
      Add-CenteredLine -gfx $g -str $suf -y ($ageY - 81.0 + 24.5) -size 66.0 -brush $gold -x ($left + $nw + 12.0 + $sfw / 2.0)
      Add-CenteredLine -gfx $g -str 'BIRTHDAY' -y $wordY -size 52.0 -brush ([Brushes]::White) -tracking 0.2
      Add-CenteredLine -gfx $g -str $PersonName -y $nameY -size $nameSize -brush $gold -maxWidth 960.0
    }

    { $_ -in @('HEAVENLY','MEMORIAL') } {
      # Someone who has died. Bottom edge as L16 with three or four lines (95px).
      $heaven = $ImageStyle -eq 'HEAVENLY'
      $years = ($LifeYears -replace '\s*-\s*', " $([char]0x2013) ").Trim()
      $nameSize = Get-UniformBlockSize -gfx $g -blockLines @($PersonName) -baseSize 96.0 -maxWidth 940.0
      $y = 1255.0
      if ($heaven) { $lastY = $y - 0.37 * 36.0; $y = $lastY - 0.37 * 36.0 - 34.0 }
      $yearSize = if ($heaven) { 46.0 } else { 52.0 }
      $yearY = $y - 0.37 * $yearSize
      $ruleY = $yearY - 0.37 * $yearSize - 34.0
      $nameY = $ruleY - 34.0 - 0.37 * $nameSize
      $kickY = $nameY - 0.37 * $nameSize - 32.0 - 15.0
      $textTop = $kickY - 15.0
      if (-not $heaven) {
        # Darkened edges draw the eye to the face.
        $vig = [GraphicsPath]::new(); $vig.AddEllipse(-330.0, -420.0, 1740.0, 1960.0)
        $pgb = [PathGradientBrush]::new($vig)
        $pgb.CenterColor = [Color]::FromArgb(0, 6, 7, 10); $pgb.SurroundColors = [Color[]]@([Color]::FromArgb(205, 6, 7, 10)); $pgb.FocusScales = [PointF]::new(0.35, 0.35)
        $g.FillRectangle($pgb, 0, 0, 1080, 1350); $pgb.Dispose(); $vig.Dispose()
      }
      Add-TranslucentBottomFade $g 0 ([int]$textTop)
      $soft = if ($heaven) { $softGold } else { $silver }
      Add-CenteredLine -gfx $g -str $(if ($heaven) { 'HAPPY HEAVENLY BIRTHDAY' } else { 'REMEMBERING' }) -y $kickY -size 40.0 -brush $soft -tracking $(if ($heaven) { 0.1 } else { 0.3 })
      Add-CenteredLine -gfx $g -str $PersonName -y $nameY -size $nameSize -brush $(if ($heaven) { $cream } else { [Brushes]::White }) -maxWidth 940.0
      if ($heaven) {
        $g.FillRectangle($soft, 366.0, ($ruleY - 1.5), 150.0, 3.0); $g.FillRectangle($soft, 564.0, ($ruleY - 1.5), 150.0, 3.0)
        $g.FillPolygon($soft, [PointF[]]@([PointF]::new(540.0, $ruleY - 9.0), [PointF]::new(549.0, $ruleY), [PointF]::new(540.0, $ruleY + 9.0), [PointF]::new(531.0, $ruleY)))
      } else { $g.FillRectangle($soft, 476.0, ($ruleY - 1.5), 128.0, 3.0) }
      Add-CenteredLine -gfx $g -str $years -y $yearY -size $yearSize -brush $(if ($heaven) { $cream } else { [Brushes]::White }) -tracking 0.08
      if ($heaven) { Add-CenteredLine -gfx $g -str "WOULD HAVE TURNED $Age TODAY" -y $lastY -size 36.0 -brush $soft -tracking 0.05 }
    }

    'WEDDING' {
      # Both names always share one line, joined by a small AND in the same line instead of an ampersand.
      $pair = @($PersonName.Trim() -split '\s+and\s+', 2)
      $rose = [SolidBrush]::new([Color]::FromArgb(243, 205, 178))
      $drawPair = {
        param($baseSize, $edge, $brush, $andBrush)
        $size = $baseSize
        while ($true) {
          $gapW = 0.3 * $size; $andSize = [Math]::Max(0.6 * $size, [Math]::Min(30.0, $size))
          $w1 = Get-LabelWidth $g $pair[0] $size
          $w2 = if ($pair.Count -gt 1) { Get-LabelWidth $g $pair[1] $size } else { 0.0 }
          $wa = if ($pair.Count -gt 1) { (Get-LabelWidth $g 'AND' $andSize) + 2 * $gapW } else { 0.0 }
          $total = $w1 + $wa + $w2
          if ($total -le 984.0) { break }
          $size = [Math]::Min($size - 0.5, $size * 984.0 / $total)
          if ($size -lt 30.0) { throw "WEDDING: '$PersonName' does not fit one line. Pass the short names fans use." }
        }
        $lineY = $edge - 0.37 * $size; $left = 540.0 - $total / 2.0
        Add-CenteredLine -gfx $g -str $pair[0] -y $lineY -size $size -brush $brush -x ($left + $w1 / 2.0) -maxWidth 1080.0
        if ($pair.Count -gt 1) {
          # Same baseline as the names.
          Add-CenteredLine -gfx $g -str 'AND' -y ($edge - 0.37 * $andSize) -size $andSize -brush $andBrush -x ($left + $w1 + $wa / 2.0) -maxWidth 1080.0
          Add-CenteredLine -gfx $g -str $pair[1] -y $lineY -size $size -brush $brush -x ($left + $w1 + $wa + $w2 / 2.0) -maxWidth 1080.0
        }
        $size
      }
      try {
        if ($LifeYears) {
          # One of them has died: a quiet card, bottom edge as HEAVENLY and MEMORIAL (95px).
          $years = ($LifeYears -replace '\s*-\s*', " $([char]0x2013) ").Trim()
          $lastY = 1255.0 - 0.37 * 36.0
          $yearY = $lastY - 0.37 * 36.0 - 34.0 - 0.37 * 50.0
          $nameEdge = $yearY - 0.37 * 50.0 - 40.0
          Add-TranslucentBottomFade $g 0 ([int]($nameEdge - 130.0))
          $nameSize = & $drawPair 84.0 $nameEdge $cream $rose
          $kickY = $nameEdge - 0.74 * $nameSize - 36.0 - 13.0
          $textTop = $kickY - 15.0
          Add-CenteredLine -gfx $g -str 'MARRIED ON THIS DAY' -y $kickY -size 34.0 -brush $rose -tracking 0.14
          Add-CenteredLine -gfx $g -str $years -y $yearY -size 50.0 -brush $cream -tracking 0.08
          Add-CenteredLine -gfx $g -str "$Age $(if ($Age -eq 1) { 'YEAR' } else { 'YEARS' }) TOGETHER" -y $lastY -size 36.0 -brush $rose -tracking 0.05
        } else {
          # Both living: the years are the celebration, bottom edge as BIRTHDAY and L23 (37px).
          Add-TranslucentBottomFade $g 0 960
          $nameSize = & $drawPair 72.0 1313.0 $rose ([Brushes]::White)
          $wordY = 1313.0 - 0.74 * $nameSize - 30.0 - 19.0
          $ageY = $wordY - 19.0 - 26.0 - 81.0
          $topY = $ageY - 81.0 - 26.0 - 19.0
          $textTop = $topY - 19.0
          Add-CenteredLine -gfx $g -str 'HAPPY' -y $topY -size 52.0 -brush ([Brushes]::White) -tracking 0.2
          $num = [string]$Age; $suf = Get-Ordinal $Age
          $nw = Get-LabelWidth $g $num 220.0; $sfw = Get-LabelWidth $g $suf 66.0
          $left = 540.0 - ($nw + 12.0 + $sfw) / 2.0
          Add-CenteredLine -gfx $g -str $num -y $ageY -size 220.0 -brush $rose -x ($left + $nw / 2.0)
          Add-CenteredLine -gfx $g -str $suf -y ($ageY - 81.0 + 24.5) -size 66.0 -brush $rose -x ($left + $nw + 12.0 + $sfw / 2.0)
          Add-CenteredLine -gfx $g -str 'ANNIVERSARY' -y $wordY -size 52.0 -brush ([Brushes]::White) -tracking 0.2
        }
      } finally { $rose.Dispose() }
    }

    'ANNIVERSARY' {
      # A film, an album or a big moment: how long ago, the title on one line, the year. Bottom edge as MEMORIAL (95px).
      $workTitle = $Title.Trim()
      $titleSize = Get-UniformBlockSize -gfx $g -blockLines @($workTitle) -baseSize 118.0 -maxWidth 984.0
      $yearY = 1255.0 - 0.37 * 60.0
      $ruleY = $yearY - 0.37 * 60.0 - 32.0
      $titleY = $ruleY - 34.0 - 0.37 * $titleSize
      $kickY = $titleY - 0.37 * $titleSize - 36.0 - 17.0
      $textTop = $kickY - 17.0
      Add-TranslucentBottomFade $g 0 ([int]$textTop)
      Add-CenteredLine -gfx $g -str "$Age $(if ($Age -eq 1) { 'YEAR' } else { 'YEARS' }) AGO TODAY" -y $kickY -size 48.0 -brush $gold -tracking 0.1
      Add-CenteredLine -gfx $g -str $workTitle -y $titleY -size $titleSize -brush ([Brushes]::White) -maxWidth 984.0
      $g.FillRectangle($gold, 476.0, ($ruleY - 2.0), 128.0, 4.0)
      Add-CenteredLine -gfx $g -str $Subtitle.Trim() -y $yearY -size 60.0 -brush $gold -tracking 0.08
    }

    'MATCHUP' {
      $vsLabel = if (-not [string]::IsNullOrWhiteSpace($Title)) { $Title.Trim() } else { 'VS' }
      # The centre word is a short marker (VS, OR, 1 OR 2); names belong in -LeftLabel/-RightLabel over each photo.
      if ($vsLabel.Length -gt 6) { throw "MATCHUP -Title '$vsLabel' is the short centre word (VS or similar, at most 6 characters): put the two names in -LeftLabel and -RightLabel." }
      $hasLabels = -not [string]::IsNullOrWhiteSpace($LeftLabel) -or -not [string]::IsNullOrWhiteSpace($RightLabel)
      if ($hasLabels) {
        Add-TranslucentBottomFade $g 720 960 212 236
        $textTop = 1000.0
        foreach ($side in @(@($LeftLabel, 270.0), @($RightLabel, 810.0))) {
          if ([string]::IsNullOrWhiteSpace($side[0])) { continue }
          $labelSize = Get-LabelSize $g $side[0] 44.0 480.0 'MATCHUP side label' 18
          Add-CenteredLine -gfx $g -str $side[0] -y 1020.0 -size $labelSize -brush $gold -x $side[1] -maxWidth 480.0 -tracking 0.01 -family $archivoFace
        }
      } else {
        Add-TranslucentBottomFade $g 800 1040 212 236
        $textTop = 1065.0
      }
      $sub = if (-not [string]::IsNullOrWhiteSpace($Subtitle)) {
        $Subtitle
      } elseif ($resolvedLines.Count -gt 0) {
        $resolvedLines[0]
      } else {
        ''
      }
      if ([string]::IsNullOrWhiteSpace($sub)) { throw "MATCHUP needs -Subtitle: a short question or hook under the centre word (at most 24 characters), e.g. -Subtitle 'PICK ONE'." }
      Add-CenteredLine -gfx $g -str $vsLabel -y 1120.0 -size 110.0 -brush ([Brushes]::White) -x 540.0 -maxWidth 960.0 -family $archivoFace
      if (-not [string]::IsNullOrWhiteSpace($sub)) {
        Add-CenteredLine -gfx $g -str $sub -y 1225.0 -size (Get-LabelSize $g $sub 60.0 960.0 'MATCHUP -Subtitle' 26) -brush ([Brushes]::White) -x 540.0 -maxWidth 960.0 -family $archivoFace
      }
    }

    'INFO' {
      if ($LayoutId -notin @('L09','L17','L18','L19','L20','L21','L22','L23')) {
        if ($StatValues.Count -eq 0 -or $StatValues.Count -ne $StatLabels.Count) {
          throw 'INFO style on L02/L14 requires matching -StatValues and -StatLabels arrays.'
        }
        Add-TranslucentBottomFade $g 740 960 212 236
        if (-not [string]::IsNullOrWhiteSpace($Title)) {
          Add-CenteredLine -gfx $g -str $Title -y 985.0 -size 75.0 -brush ([Brushes]::White) -x 540.0 -maxWidth 960.0 -family $archivoFace
        }
        $cols = $StatValues.Count
        $colW = 1080.0 / $cols
        $maxColW = $colW - 40.0
        for ($i = 0; $i -lt $cols; $i++) {
          $cx = ($colW / 2.0) + ($colW * $i)
          Add-CenteredLine -gfx $g -str $StatValues[$i] -y 1135.0 -size 115.0 -brush ([Brushes]::White) -x $cx -maxWidth ([Math]::Min(317.5, $maxColW)) -family $archivoFace
          Add-CenteredLine -gfx $g -str $StatLabels[$i] -y 1235.0 -size 47.5 -brush ([Brushes]::White) -x $cx -maxWidth ([Math]::Min(320.0, $maxColW)) -family $archivoFace
        }
      }
    }
  }

  Assert-PhotosUsable $textTop
  Save-PngAtomically $b $OutputPath
} finally {
  $gold.Dispose()
  $ivory.Dispose()
  $ink.Dispose()
  $accentRed.Dispose()
  $cream.Dispose()
  $softGold.Dispose()
  $silver.Dispose()
  $g.Dispose()
  $b.Dispose()
  $fonts.Dispose()
}
