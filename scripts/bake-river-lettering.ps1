# Rebuild the single-channel die-cut lightbox atlas.
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
$words=@('浦江灵讯','七街工坊','东海云台','云舟渡口','星河百货','玉衡药局','虹桥商会','夜航快递','山海书局','青莲剑社','云端客栈','江南茶室','海上花园','问道会馆','天工智造','明珠影城')
$bitmap=[Drawing.Bitmap]::new(4096,256)
$g=[Drawing.Graphics]::FromImage($bitmap)
$g.Clear([Drawing.Color]::Black)
$g.TextRenderingHint=[Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$font=[Drawing.Font]::new('Microsoft YaHei',48,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel)
$align=[Drawing.StringFormat]::new()
$align.Alignment=[Drawing.StringAlignment]::Center
$align.LineAlignment=[Drawing.StringAlignment]::Center
for($i=0;$i -lt $words.Count;$i++){
 for($j=0;$j -lt 4;$j++){
  $g.DrawString([string]$words[$i][$j],$font,[Drawing.Brushes]::White,[Drawing.RectangleF]::new($i*64,$j*64,64,64),$align)
 }
}
$g.DrawString('七 街 里   /   2 号 楼',$font,[Drawing.Brushes]::White,[Drawing.RectangleF]::new(1024,0,512,80),$align)
$g.DrawString('浦 江 街 道   ·   1 7 弄',$font,[Drawing.Brushes]::White,[Drawing.RectangleF]::new(1024,80,512,80),$align)
$g.DrawString('灵 讯 门 禁',$font,[Drawing.Brushes]::White,[Drawing.RectangleF]::new(1024,160,320,80),$align)
# 256 x 64 shop plates with an independent vertical setting of each name.
$shops=@('西街鱼行','冷链速运','七街夜市','灵材药铺','云舟票务','江南茶社','修缮工坊','滨江邮局','海上花店','灵脉供电','星河百货','浦江旅社','甲辰面馆','望月书房','灵石寄售','沪上弄堂')
for($i=0;$i -lt $shops.Count;$i++){
 $g.DrawString($shops[$i],$font,[Drawing.Brushes]::White,[Drawing.RectangleF]::new((2048+($i%4)*256),([Math]::Floor($i/4)*64),256,64),$align)
 for($j=0;$j -lt 4;$j++){
  $g.DrawString([string]$shops[$i][$j],$font,[Drawing.Brushes]::White,[Drawing.RectangleF]::new((3072+$i*64),($j*64),64,64),$align)
 }
}
$mask=[byte[]]::new(131072)
for($y=0;$y -lt 256;$y++){
 for($x=0;$x -lt 4096;$x++){
  if($bitmap.GetPixel($x,$y).R -gt 88){$n=$y*4096+$x; $mask[$n -shr 3]=$mask[$n -shr 3] -bor (1 -shl ($n -band 7))}
 }
}
$g.Dispose();$font.Dispose();$bitmap.Dispose();$align.Dispose()
[IO.File]::WriteAllText((Join-Path $PSScriptRoot '../shanghai/roof-letters.json'),'"'+[Convert]::ToBase64String($mask)+'"',[Text.UTF8Encoding]::new($false))
