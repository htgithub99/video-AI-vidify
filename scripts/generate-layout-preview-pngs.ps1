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
$face=$fonts.Families[0]
if ($face.Name -ne 'Montserrat') { throw 'Missing Montserrat Bold' }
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
function Add-Fade {
 $brush=[LinearGradientBrush]::new([Rectangle]::new(0,214,432,296),[Color]::FromArgb(0,0,0,0),[Color]::Black,90.0)
 $brush.WrapMode=[WrapMode]::TileFlipY
 $g.FillRectangle($brush,0,215,432,295);$brush.Dispose()
 $g.FillRectangle([Brushes]::Black,0,510,432,30)
}
# Smooth translucent dark fade (~87-91% opacity) with zero hard cutoff line for L11 (QUOTE) and L16 (OVERLAY).
function Add-TranslucentFade([int]$startY=310,[int]$fullY=398,[int]$midAlpha=222,[int]$botAlpha=232) {
 $prevSmooth=$g.SmoothingMode
 $g.SmoothingMode='None'
 for ($y=$startY; $y -lt 540; $y++) {
   if ($y -lt $fullY) {
     $t=($y-$startY)/[double]($fullY-$startY)
     $s=($t*$t)*(3.0-2.0*$t)
     $a=[int][Math]::Round($midAlpha*$s)
   } else {
     $t=($y-$fullY)/[double](540-$fullY)
     $a=[int][Math]::Round($midAlpha+($botAlpha-$midAlpha)*$t)
   }
   $br=[SolidBrush]::new([Color]::FromArgb($a,0,0,0))
   $g.FillRectangle($br,-1,$y,434,1)
   $br.Dispose()
 }
 $g.SmoothingMode=$prevSmooth
}
# Center using the visible glyphs. Limit width so long headlines keep safe margins.
function Add-LineText([string]$str,$y,$size,$brush=$white,$x=216,$maxWidth=396,$tracking=.035,[switch]$Italic){
 $glyphs=[GraphicsPath]::new()
 $fmt=[StringFormat]::GenericTypographic
 $font=[Font]::new($face,$size,[FontStyle]::Bold,[GraphicsUnit]::Pixel)
 $fmt.FormatFlags=$fmt.FormatFlags -bor [StringFormatFlags]::MeasureTrailingSpaces
 $cursor=0
 foreach($letter in $str.ToUpperInvariant().ToCharArray()){
   $glyphs.AddString([string]$letter,$face,[int][FontStyle]::Bold,$size,[PointF]::new($cursor,0),$fmt)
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
function Add-NewsRibbon {
 $ink=[SolidBrush]::new([Color]::FromArgb(207,42,37))
 foreach($seg in @(@(20,149),@(173,7),@(184,7))){
   $x=$seg[0];$w=$seg[1]
   $g.FillPolygon($ink,[Point[]]@([Point]::new(($x+11),377),[Point]::new(($x+$w+11),377),[Point]::new(($x+$w),402),[Point]::new($x,402)))
 }
 $g.FillPolygon($white,[Point[]]@([Point]::new(104,402),[Point]::new(183,402),[Point]::new(180,407),[Point]::new(101,407)))
 Add-LineText 'BREAKING NEWS' 390 14 $white 100 133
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
Start-Card;Add-Photo 10;Add-TranslucentFade 312 396 222 232
$g.FillRectangle($red,68,388,118,2);$g.FillRectangle($red,246,388,118,2)
Add-LineText ([string][char]0x201D) 388 56 $red 216 40
Add-LineText 'THE BEST PART OF SUNDAY' 430 24
Add-LineText 'IS WATCHING THIS TEAM' 460 24
Add-LineText 'PLAY FOR EACH OTHER.' 490 24
Save-Card L11
Start-Card;Add-Photo 14;Add-Fade;Add-NewsRibbon
Add-LineText 'A HEATED EXCHANGE ON AIR' 427 17 $white 216 320 .065
Add-LineText 'CHANGES THE DEBATE.' 449 17 $white 216 320 .065;Save-Card L12
Start-Card;Add-Photo 3 0 0 216 540;Add-Photo 9 216 0 216 540;Save-Card L13
Start-Card;Add-Photo 10;Add-Inset 12 266 358 146;Save-Card L14
Start-Card;Add-Photo 4;Save-Card L15
Start-Card
Add-Photo 11
Add-TranslucentFade 312 396 222 232
Add-LineText 'WHO WOULD YOU TRUST' 394 27 $white 216 398 0 -Italic
Add-LineText 'WITH THE BALL ON' 430 27 $white 216 398 0 -Italic
Add-LineText 'THE FINAL PLAY?' 466 27 $white 216 398 0 -Italic
Save-Card L16

# Preserve the original marker strokes on both paper samples.
function Save-PaperCard($id,$source) {
  $sample=[Image]::FromFile("$root/sources/$source")
  Start-Card
  $g.DrawImage($sample,[Rectangle]::new(0,0,432,540))
  $sample.Dispose()
  Save-Card $id
}
Start-Card
Add-Photo 12 0 0 432 378
$ivory = [SolidBrush]::new([Color]::FromArgb(247,243,232))
$ink = [SolidBrush]::new([Color]::FromArgb(20,20,20))
$accent = [SolidBrush]::new([Color]::FromArgb(204,24,30))
$g.FillRectangle($ivory,0,378,432,162)
Add-LineText 'WHAT SONG STILL' 421 30 $ink 216 404
Add-LineText 'TAKES YOU BACK TO' 457 30 $ink 216 404
Add-LineText 'THAT FIRST SUMMER?' 493 30 $accent 216 404
$ivory.Dispose();$ink.Dispose();$accent.Dispose()
Save-Card QUESTION
Save-PaperCard SIGN 'held-sign.png'
Start-Card;Add-Photo 13 0 0 216 540;Add-Photo 11 216 0 216 540;Add-Fade;Add-LineText 'VS' 375 65;Add-LineText 'SUNDAY NIGHT' 457 40;Save-Card MATCHUP
Start-Card;Add-Photo 12;Add-Fade;Add-LineText 'GAME STATS' 345 32
foreach($i in 0..2){$x=72+144*$i;Add-LineText @(312,24,3)[$i] 425 48 $white $x 127;Add-LineText @('YARDS','PASSES','TD')[$i] 475 19 $white $x 128}
Save-Card INFO
$music.Dispose();$sports.Dispose()
$editorial.Dispose()

# Portable visual guide for assistants without access to the local app.
$ids = @('L01','L02','L03','L04','L05','RIGHT','L06','BOTTOM','L07','L08','L09','L10','L11','L12','L13','L14','L15','L16','QUESTION','SIGN','MATCHUP','INFO')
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
