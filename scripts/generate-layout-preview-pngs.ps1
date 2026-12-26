# Render the library's fixed 4:5 layout examples from the AI photo sheets.
using namespace System.Drawing
using namespace System.Drawing.Drawing2D
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=Join-Path $PSScriptRoot '../public/facebook/layout-previews'
$music=[Image]::FromFile("$root/sources/music.png")
$sports=[Image]::FromFile("$root/sources/sports.png")
$editorial=[Image]::FromFile("$root/sources/editorial.png")
$fonts=[System.Drawing.Text.PrivateFontCollection]::new()
$fonts.AddFontFile((Resolve-Path "$root/sources/Montserrat-Bold.ttf").Path)
$fonts.AddFontFile((Resolve-Path "$root/sources/ArchivoBlack-Regular.ttf").Path)
$face=$fonts.Families | Where-Object { $_.Name -eq 'Montserrat' } | Select-Object -First 1
$archivoFace=$fonts.Families | Where-Object { $_.Name -match 'Archivo' } | Select-Object -First 1
if (-not $face) { throw 'Missing Montserrat Bold' }
if (-not $archivoFace) { throw 'Missing Archivo Black' }
$white=[Brushes]::White
$red=[Brushes]::Crimson
function Start-Card {
 $script:b=[Bitmap]::new(432,540)
 $script:g=[Graphics]::FromImage($b)
 $g.Clear([Color]::White)
 $g.SmoothingMode='AntiAlias'
 $g.InterpolationMode='HighQualityBicubic'
 $g.TextRenderingHint='AntiAliasGridFit'
}
function Save-Card($id){
 $g.Dispose()
 $b.Save("$root/$id.png",[Imaging.ImageFormat]::Png)
 $b.Dispose()
}
function Add-Photo([int]$i,[int]$x=0,[int]$y=0,[int]$w=432,[int]$h=540,[double]$top=.12){
 if($i -le 9){$src=$music;$xs=0,366,729,1122;$ys=0,467,935,1402;$n=3;$i--}
 elseif($i -le 13){$src=$sports;$xs=0,561,1122;$ys=0,701,1402;$n=2;$i-=10}
 else{$src=$editorial;$xs=0,($src.Width/2),$src.Width;$ys=0,$src.Height;$n=2;$i-=14}
 $c=$i%$n;$r=[int][Math]::Floor($i/$n)
 $sw=$xs[$c+1]-$xs[$c]-6;$sh=$ys[$r+1]-$ys[$r]-6
 $scale=[Math]::Max($w/$sw,$h/$sh)
 $cw=$w/$scale;$ch=$h/$scale
 $g.DrawImage($src,[Rectangle]::new($x,$y,$w,$h),[int]($xs[$c]+3+($sw-$cw)/2),[int]($ys[$r]+3+($sh-$ch)*$top),[int]$cw,[int]$ch,[GraphicsUnit]::Pixel)
}
# Shared text scrim (same curve as render-facebook-post-layout.ps1, which draws it at 2.5x).
# fullY is the top of the text block. The fade starts 1.5 text-zone heights above it, reaches ~90% darkness
# 0.3 zone heights above the first line and deepens to ~96% at the bottom, so every line sits on clean dark
# while the photo melts in above. startY/midAlpha/botAlpha are kept for older calls; startY only extends it.
function Add-TranslucentFade([int]$startY=320,[int]$fullY=410,[int]$midAlpha=230,[int]$botAlpha=245) {
 $prevSmooth=$g.SmoothingMode
 $g.SmoothingMode='None'
 $zone=540-$fullY
 $solidY=[int][Math]::Round($fullY-0.30*$zone)
 $begin=[int][Math]::Max(0,[Math]::Min($startY,[Math]::Round($solidY-1.20*$zone)))
 for ($y=$begin; $y -lt 540; $y++) {
   if ($y -lt $solidY) {
     $t=($y-$begin)/[double][Math]::Max(1,($solidY-$begin))
     $a=[int][Math]::Round(230*($t*$t)*(3.0-2.0*$t))
   } else {
     $t=($y-$solidY)/[double][Math]::Max(1,(540-$solidY))
     $a=[int][Math]::Round(230+(245-230)*$t)
   }
   $br=[SolidBrush]::new([Color]::FromArgb($a,0,0,0))
   $g.FillRectangle($br,-1,$y,434,1)
   $br.Dispose()
 }
 $g.SmoothingMode=$prevSmooth
}
# Center using the visible glyphs. Limit width so long headlines keep safe margins.
# Every layout letters in Archivo Black with 1% tracking, the L16 lettering, unless a call passes another family.
function Add-LineText([string]$str,$y,$size,$brush=$white,$x=216,$maxWidth=396,$tracking=.01,[switch]$Italic,$family=$archivoFace){
 $glyphs=[GraphicsPath]::new()
 $fmt=[StringFormat]::GenericTypographic
 $style=if($family.Name -match 'Archivo|Impact'){[FontStyle]::Regular}else{[FontStyle]::Bold}
 $font=[Font]::new($family,$size,$style,[GraphicsUnit]::Pixel)
 $fmt.FormatFlags=$fmt.FormatFlags -bor [StringFormatFlags]::MeasureTrailingSpaces
 $cursor=0
 foreach($letter in $str.ToUpperInvariant().ToCharArray()){
   $glyphs.AddString([string]$letter,$family,[int]$style,$size,[PointF]::new($cursor,0),$fmt)
   $cursor+=$g.MeasureString([string]$letter,$font,[PointF]::Empty,$fmt).Width+$size*$tracking
 }
 if ($Italic) {
   $slant=[Matrix]::new()
   $slant.Shear(-0.19,0)
   $glyphs.Transform($slant)
   $slant.Dispose()
 }
 $box=$glyphs.GetBounds()
 $fit=[Math]::Min(1.0,$maxWidth/$box.Width)
 $state=$g.Save()
 $g.TranslateTransform($x,$y)
 $g.ScaleTransform($fit,$fit)
 $g.TranslateTransform(-$box.X-$box.Width/2,-$box.Y-$box.Height/2)
 $g.FillPath($brush,$glyphs)
 $g.Restore($state)
 $glyphs.Dispose();$fmt.Dispose();$font.Dispose()
}
# Dynamic text block layout helper on 432x540 preview canvas (exact 1/2.5 scale of 1080x1350).
function Get-PreviewLineWidth([string]$str,$size,$tracking=.01,$family=$archivoFace){
 if([string]::IsNullOrWhiteSpace($str)){return 0.0}
 $gl=[GraphicsPath]::new();$fmt=[StringFormat]::GenericTypographic
 $st=if($family.Name -match 'Archivo|Impact'){[FontStyle]::Regular}else{[FontStyle]::Bold}
 $fn=[Font]::new($family,$size,$st,[GraphicsUnit]::Pixel)
 $fmt.FormatFlags=$fmt.FormatFlags -bor [StringFormatFlags]::MeasureTrailingSpaces
 $cur=0.0
 foreach($lt in $str.ToUpperInvariant().ToCharArray()){
   $gl.AddString([string]$lt,$family,[int]$st,$size,[PointF]::new($cur,0),$fmt)
   $cur+=$g.MeasureString([string]$lt,$fn,[PointF]::Empty,$fmt).Width+$size*$tracking
 }
 $w=[double]$gl.GetBounds().Width
 $gl.Dispose();$fmt.Dispose();$fn.Dispose()
 return $w
}
function Get-PreviewUniformSize([string[]]$lines,$baseSize,$maxWidth=384.0,$tracking=.01,$family=$archivoFace){
 $widest=0.0
 foreach($ln in $lines){$w=Get-PreviewLineWidth $ln $baseSize $tracking $family;if($w -gt $widest){$widest=$w}}
 if($widest -le $maxWidth -or $widest -le 0.01){return [double]$baseSize}
 return [double]($baseSize*($maxWidth/$widest))
}
function Add-NewsRibbon([double]$ribbonTopY=426.0) {
 $ink=[SolidBrush]::new([Color]::FromArgb(207,42,37))
 $rTop=[int][Math]::Round($ribbonTopY);$rBot=$rTop+25
 foreach($seg in @(@(24,149),@(177,7),@(188,7))){
   $x=$seg[0];$w=$seg[1]
   $g.FillPolygon($ink,[Point[]]@([Point]::new(($x+11),$rTop),[Point]::new(($x+$w+11),$rTop),[Point]::new(($x+$w),$rBot),[Point]::new($x,$rBot)))
 }
 $g.FillPolygon($white,[Point[]]@([Point]::new(108,$rBot),[Point]::new(187,$rBot),[Point]::new(184,($rBot+5)),[Point]::new(105,($rBot+5))))
 Add-LineText 'BREAKING NEWS' ($rTop+13.0) 14 $white 104 136 .02 -family $archivoFace
 $ink.Dispose()
}
function Add-Inset($i,$x,$y,$d){
 $path=[GraphicsPath]::new();$path.AddEllipse($x,$y,$d,$d)
 $state=$g.Save();$g.SetClip($path);Add-Photo $i $x $y $d $d;$g.Restore($state)
 $pen=[Pen]::new([Color]::White,3);$g.DrawPath($pen,$path);$pen.Dispose();$path.Dispose()
}
Start-Card;Add-Photo 1;Save-Card L01
Start-Card;Add-Photo 2;Save-Card L02
Start-Card;Add-Photo 4 0 0 432 291 .08
$path=[GraphicsPath]::new();$path.AddPolygon([Point[]]@([Point]::new(0,290),[Point]::new(432,254),[Point]::new(432,540),[Point]::new(0,540)))
$g.SetClip($path);Add-Photo 6 0 254 432 286 0;$g.ResetClip();$path.Dispose()
$pen=[Pen]::new([Color]::White,2);$g.DrawLine($pen,0,290,432,254);$pen.Dispose();Save-Card L03
Start-Card;Add-Photo 10 0 0 216 540;Add-Photo 11 216 0 216 540;Save-Card L04
# Mirror the panel geometry only, keeping the photos in their original orientation.
function Add-AngledTriptych([bool]$right) {
 Start-Card
 $edge=0;$a=233;$joint=203;$base=226;$heroX=203;$detailX=0
 if(!$right){$edge=432;$a=199;$joint=229;$base=206;$heroX=0;$detailX=199}
 Add-Photo 2 $heroX 0 229 540
 $pTop=[Point]::new($a,0);$pMid=[Point]::new($joint,285);$pEnd=[Point]::new($base,540)
 $pSide=[Point]::new($edge,298)
 $upper=[GraphicsPath]::new();$lower=[GraphicsPath]::new()
 $upper.AddPolygon([Point[]]@([Point]::new($edge,0),$pTop,$pMid,$pSide))
 $lower.AddPolygon([Point[]]@($pSide,$pMid,$pEnd,[Point]::new($edge,540)))
 $g.SetClip($upper);Add-Photo 3 $detailX 0 233 299 0
 $g.SetClip($lower);Add-Photo 7 $detailX 284 233 256 0
 $g.ResetClip();$upper.Dispose();$lower.Dispose()
 $pen=[Pen]::new([Color]::White,3)
 $g.DrawLines($pen,[Point[]]@($pTop,$pMid,$pEnd))
 $g.DrawLine($pen,$pSide,$pMid)
 $g.DrawRectangle($pen,1,1,430,538);$pen.Dispose()
 if($right){Save-Card RIGHT}else{Save-Card L05}
}
Add-AngledTriptych $false
Add-AngledTriptych $true
Start-Card;Add-Photo 12 0 0 432 315 .14;Add-Photo 10 0 315 216 225;Add-Photo 11 216 315 216 225;Save-Card L06
Start-Card;Add-Photo 3 0 0 215 250;Add-Photo 7 217 0 215 250;Add-Photo 4 0 252 432 288 .12;Save-Card BOTTOM
Start-Card;Add-Photo 4 0 0 215 269;Add-Photo 8 217 0 215 269;Add-Photo 3 0 271 215 269;Add-Photo 9 217 271 215 269;Save-Card L07
Start-Card;Add-Photo 2 109 0 214 540;Add-Photo 3 0 0 107 269;Add-Photo 7 0 271 107 269;Add-Photo 9 325 0 107 269;Add-Photo 6 325 271 107 269;Save-Card L08
Start-Card
foreach($i in 0..8){$x=144*($i%3);$y=180*[Math]::Floor($i/3);Add-Photo ($i+1) $x $y 144 180;$g.FillEllipse([Brushes]::Black,$x+5,$y+146,28,28);Add-LineText ([string][char](65+$i)) ($y+160) 17 $white ($x+19)}
Save-Card L09
Start-Card;$g.Clear([Color]::FromArgb(31,31,34))
foreach($i in 0..2){$state=$g.Save();$g.TranslateTransform(216,270);$g.RotateTransform(@(-13,12,0)[$i]);$g.FillRectangle($white,-165,-205,330,410);Add-Photo @(2,6,4)[$i] -160 -200 320 400;$g.Restore($state)}
Save-Card L10
# L11:QUOTE (comfortable 1.24x leading + original 38px/95px header gap + dynamic 3-tier scrim)
Start-Card;Add-Photo 10
$qLines=@('THE BEST PART OF SUNDAY','IS WATCHING THIS TEAM','PLAY FOR EACH OTHER.')
$qSize=Get-PreviewUniformSize $qLines 24.0 384.0 .01 $archivoFace
$qStep=$qSize*1.24;$qHalf=$qSize*0.37
$qLastY=540.0-38.0-$qHalf;$qFirstY=$qLastY-($qLines.Count-1)*$qStep
$qHeaderY=$qFirstY-38.0
Add-TranslucentFade ([int][Math]::Round($qHeaderY-74.0)) ([int][Math]::Round($qHeaderY+16.0)) 210 236
$gold=[SolidBrush]::new([Color]::FromArgb(255,212,42))
$qBarY=[int][Math]::Round($qHeaderY)
$g.FillRectangle($red,68,$qBarY,118,2);$g.FillRectangle($red,246,$qBarY,118,2)
Add-LineText ([string][char]0x201D) $qHeaderY 56 $red 216 40
for($i=0;$i -lt $qLines.Count;$i++){
  $br=if($i -eq 1){$gold}else{$white}
  Add-LineText $qLines[$i] ($qFirstY+$i*$qStep) $qSize $br 216 384 .01 -family $archivoFace
}
$gold.Dispose()
Save-Card L11

# L12:NEWS (comfortable 1.26x leading + original clean gap below ribbon + dynamic 3-tier scrim)
Start-Card;Add-Photo 14
$nLines=@('A HEATED EXCHANGE ON AIR','CHANGES THE DEBATE.')
$nSize=Get-PreviewUniformSize $nLines 21.0 380.0 .01 $archivoFace
$nStep=$nSize*1.26;$nHalf=$nSize*0.37
$nLastY=540.0-38.0-$nHalf;$nFirstY=$nLastY-($nLines.Count-1)*$nStep
$rTopY=$nFirstY-54.0
Add-TranslucentFade ([int][Math]::Round($rTopY-80.0)) ([int][Math]::Round($rTopY+10.0)) 212 236
Add-NewsRibbon $rTopY
for($i=0;$i -lt $nLines.Count;$i++){
  Add-LineText $nLines[$i] ($nFirstY+$i*$nStep) $nSize $white 216 380 .01 -family $archivoFace
}
Save-Card L12

Start-Card;Add-Photo 3 0 0 216 540;Add-Photo 9 216 0 216 540;Save-Card L13
Start-Card;Add-Photo 10;Add-Inset 12 266 358 146;Save-Card L14
Start-Card;Add-Photo 4;Save-Card L15

# L16:OVERLAY (comfortable 1.24x leading + bottom safe anchor + dynamic 3-tier scrim)
Start-Card;Add-Photo 11
$oLines=@('WHO WOULD YOU TRUST','WITH THE BALL ON','THE FINAL PLAY?')
$oSize=Get-PreviewUniformSize $oLines 27.0 384.0 .01 $archivoFace
$oStep=$oSize*1.24;$oHalf=$oSize*0.37
$oLastY=540.0-38.0-$oHalf;$oFirstY=$oLastY-($oLines.Count-1)*$oStep
$oTopEdge=$oFirstY-$oHalf
Add-TranslucentFade ([int][Math]::Round($oTopEdge-86.0)) ([int][Math]::Round($oTopEdge)) 210 236
$gold=[SolidBrush]::new([Color]::FromArgb(255,212,42))
for($i=0;$i -lt $oLines.Count;$i++){
  $br=if($i -eq ($oLines.Count-1)){$gold}else{$white}
  Add-LineText $oLines[$i] ($oFirstY+$i*$oStep) $oSize $br 216 384 .01 -family $archivoFace
}
$gold.Dispose()
Save-Card L16

# Soft dark fade at the bottom of one grid cell (L17/L18 labels).
function Add-CellFade([double]$x,[double]$y,[double]$w,[double]$h,[int]$maxAlpha=215){
 $prev=$g.SmoothingMode;$g.SmoothingMode='None'
 for($k=0;$k -lt [int]$h;$k++){$t=$k/[double][Math]::Max(1,$h);$a=[int][Math]::Round($maxAlpha*(($t*$t)*(3.0-2.0*$t)));$br=[SolidBrush]::new([Color]::FromArgb($a,0,0,0));$g.FillRectangle($br,[float]$x,[float]($y+$k),[float]$w,1);$br.Dispose()}
 $g.SmoothingMode=$prev
}
# L17:INFO six labeled portraits above a headline band (render script draws the same at 2.5x).
Start-Card
$seam=[SolidBrush]::new([Color]::FromArgb(18,18,20));$gold=[SolidBrush]::new([Color]::FromArgb(255,212,42))
$g.FillRectangle($seam,0,0,432,540)
$names=@('ROSE MILLER','JUNE HOLT','KAY MASON','LILY GRANT','MAE COLE','ANNA REID')
$roles=@('LEAD VOCALS','GUITAR','PIANO','HARMONY','BASS','FIDDLE')
$notes=@('1929-2003','AGE 71','AGE 68','1946-2017','AGE 75','AGE 62')
foreach($i in 0..5){$x=144*($i%3);$y=216*[Math]::Floor($i/3);Add-Photo ($i+1) ($x+1) ($y+1) 142 214;Add-CellFade ($x+1) ($y+120) 142 95
 Add-LineText $names[$i] ($y+168) 16 $white ($x+72) 132 .01 -family $archivoFace
 Add-LineText $roles[$i] ($y+187) 10 $white ($x+72) 132
 Add-LineText $notes[$i] ($y+203) 13 $gold ($x+72) 132 .01 -family $archivoFace}
$g.FillRectangle($seam,0,432,432,108)
Add-LineText 'SIX VOICES, ONE STAGE' 471.12 24 $white 216 392 .01 -family $archivoFace
Add-LineText 'THE 1974 COUNTRY TOUR' 500.88 24 $gold 216 392 .01 -family $archivoFace
$seam.Dispose();$gold.Dispose()
Save-Card L17

# L18:INFO group then and now: archival row, headline band, recent row.
Start-Card
$seam=[SolidBrush]::new([Color]::FromArgb(18,18,20));$gold=[SolidBrush]::new([Color]::FromArgb(255,212,42))
$g.FillRectangle($seam,0,0,432,540)
$names=@('ROSE','JUNE','KAY','LILY');$then=@('24','31','28','22');$now=@('76','83','80','74')
foreach($i in 0..7){$r=[Math]::Floor($i/4);$c=$i%4;$x=108*$c;$y=if($r -eq 0){0}else{326}
 Add-Photo (@(1,2,3,4,5,6,7,8)[$i]) ($x+1) ($y+1) 106 212;Add-CellFade ($x+1) ($y+128) 106 85
 Add-LineText $names[$c] ($y+172) 12 $white ($x+54) 98 .01 -family $archivoFace
 Add-LineText (@($then,$now)[$r][$c]) ($y+191) 16 $gold ($x+54) 98 .01 -family $archivoFace}
foreach($r in 0..1){$ty=if($r -eq 0){7}else{333};$g.FillRectangle($seam,7,$ty,56,22);Add-LineText (@('1974','2026')[$r]) ($ty+11) 14 $gold 35 50 .01 -family $archivoFace}
Add-LineText 'THE 1974 COUNTRY TOUR' 257.84 26 $gold 216 392 .01 -family $archivoFace
Add-LineText '52 YEARS LATER' 285.12 18 $white 216 392 .01 -family $archivoFace
$seam.Dispose();$gold.Dispose()
Save-Card L18

# Preserve the original marker strokes on both paper samples.
function Save-PaperCard($id,$source) {
  $sample=[Image]::FromFile("$root/sources/$source")
  Start-Card
  $g.DrawImage($sample,[Rectangle]::new(0,0,432,540))
  $sample.Dispose()
  Save-Card $id
}

# QUESTION (comfortable 1.24x leading + adaptive ivory panel height clamped inside 23%-30% safe zone)
Start-Card
$pLines=@('WHAT SONG STILL','TAKES YOU BACK TO','THAT FIRST SUMMER?')
$pSize=Get-PreviewUniformSize $pLines 27.0 384.0 .01 $archivoFace
$pStep=$pSize*1.24;$pHalf=$pSize*0.37
$pBlockH=(($pLines.Count-1)*$pStep)+(2.0*$pHalf)
$panelH=[int][Math]::Round([Math]::Max(124.0,[Math]::Min(162.0,$pBlockH+66.0)))
$panelTop=540-$panelH
Add-Photo 12 0 0 432 $panelTop
$ivory = [SolidBrush]::new([Color]::FromArgb(247,243,232))
$ink = [SolidBrush]::new([Color]::FromArgb(20,20,20))
$accent = [SolidBrush]::new([Color]::FromArgb(204,24,30))
$g.FillRectangle($ivory,0,$panelTop,432,$panelH)
$pCenterY=$panelTop+($panelH/2.0)-2.0
$pFirstY=$pCenterY-(($pLines.Count-1)*$pStep/2.0)
for($i=0;$i -lt $pLines.Count;$i++){
  $br=if($i -eq ($pLines.Count-1)){$accent}else{$ink}
  Add-LineText $pLines[$i] ($pFirstY+$i*$pStep) $pSize $br 216 384 .01 -family $archivoFace
}
$ivory.Dispose();$ink.Dispose();$accent.Dispose()
Save-Card QUESTION
# SIGN: blank sign photo lettered in Archivo Black like L16 (render script: -SignBox 180,627.5,722.5,550).
Start-Card
$blank=[Image]::FromFile("$root/sources/blank-sign.png");$g.DrawImage($blank,[Rectangle]::new(0,0,432,540));$blank.Dispose()
$sLines=@('YOUR FIRST','COUNTRY','CONCERT?')
$sSize=Get-PreviewUniformSize $sLines 40.0 265.9 .01 $archivoFace
$sMax=(220*0.80)/((($sLines.Count-1)*1.24)+0.74);if($sSize -gt $sMax){$sSize=$sMax}
$sStep=$sSize*1.24;$sFirst=361.0-(($sLines.Count-1)*$sStep/2.0)
$ink=[SolidBrush]::new([Color]::FromArgb(20,20,20));$accent=[SolidBrush]::new([Color]::FromArgb(204,24,30))
for($i=0;$i -lt $sLines.Count;$i++){$br=if($i -eq ($sLines.Count-1)){$accent}else{$ink};Add-LineText $sLines[$i] ($sFirst+$i*$sStep) $sSize $br 216.5 265.9}
$ink.Dispose();$accent.Dispose()
Save-Card SIGN
Start-Card;Add-Photo 13 0 0 216 540;Add-Photo 11 216 0 216 540;Add-TranslucentFade 304 398 212 236;Add-LineText 'VS' 422 62 $white 216 384;Add-LineText 'SUNDAY NIGHT' 488 38 $white 216 384;Save-Card MATCHUP
Start-Card;Add-Photo 12;Add-TranslucentFade 296 384 212 236;Add-LineText 'GAME STATS' 394 30 $white 216 384
foreach($i in 0..2){$x=72+144*$i;Add-LineText @(312,24,3)[$i] 454 46 $white $x 127;Add-LineText @('YARDS','PASSES','TD')[$i] 494 19 $white $x 128}
Save-Card INFO
$music.Dispose();$sports.Dispose()
$editorial.Dispose()

# Portable visual guide for assistants without access to the local app.
$ids = @('L01','L02','L03','L04','L05','RIGHT','L06','BOTTOM','L07','L08','L09','L10','L11','L12','L13','L14','L15','L16','L17','L18','QUESTION','SIGN','MATCHUP','INFO')
$sheet = [Bitmap]::new(1680,1544)
$canvas = [Graphics]::FromImage($sheet)
$canvas.Clear([Color]::FromArgb(30,30,34))
$canvas.InterpolationMode='HighQualityBicubic'
$label = [Font]::new($face,18,[FontStyle]::Bold,[GraphicsUnit]::Pixel)
for ($i=0; $i -lt $ids.Count; $i++) {
  $tile=[Image]::FromFile("$root/$($ids[$i]).png")
  $x=($i%6)*280+12
  $y=[Math]::Floor($i/6)*383+12
  $canvas.DrawImage($tile,$x,$y,256,320)
  $tile.Dispose()
  $canvas.DrawString($ids[$i],$label,$white,$x,($y+330))
}
$label.Dispose()
$canvas.Dispose()
$sheet.Save("$root/layout-guide.png",[Imaging.ImageFormat]::Png)
$sheet.Dispose()

$face.Dispose();$fonts.Dispose()
