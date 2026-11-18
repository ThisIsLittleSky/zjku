param([Parameter(Mandatory=$true, ValueFromRemainingArguments=$true)][string[]]$Paths)

# World-space bbox + effective scale of a GLB, resolving node matrices.
# Column-major 16-float matrices, glTF spec. ASCII-only for PS 5.1.

function Read-Json([string]$path) {
  $fs = [System.IO.File]::OpenRead($path)
  try {
    $br = New-Object System.IO.BinaryReader($fs)
    $null = $br.ReadUInt32(); $null = $br.ReadUInt32(); $null = $br.ReadUInt32()
    $len = $br.ReadUInt32(); $null = $br.ReadUInt32()
    $s = [System.Text.Encoding]::UTF8.GetString($br.ReadBytes([int]$len)).TrimEnd([char]32, [char]0)
    return ($s | ConvertFrom-Json)
  } finally { $fs.Dispose() }
}

function Ident { return @(1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1) }

function Mul([double[]]$a, [double[]]$b) {
  $r = New-Object double[] 16
  for ($c = 0; $c -lt 4; $c++) {
    for ($row = 0; $row -lt 4; $row++) {
      $sum = 0.0
      for ($k = 0; $k -lt 4; $k++) { $sum += $a[$k*4 + $row] * $b[$c*4 + $k] }
      $r[$c*4 + $row] = $sum
    }
  }
  return $r
}

function Local([object]$n) {
  if ($n.matrix) { return [double[]]@($n.matrix) }
  $t = @(0.0,0.0,0.0); $s = @(1.0,1.0,1.0); $q = @(0.0,0.0,0.0,1.0)
  if ($n.translation) { $t = @([double]$n.translation[0],[double]$n.translation[1],[double]$n.translation[2]) }
  if ($n.scale) { $s = @([double]$n.scale[0],[double]$n.scale[1],[double]$n.scale[2]) }
  if ($n.rotation) { $q = @([double]$n.rotation[0],[double]$n.rotation[1],[double]$n.rotation[2],[double]$n.rotation[3]) }
  $x,$y,$z,$w = $q
  $r00 = 1-2*($y*$y+$z*$z); $r01 = 2*($x*$y-$z*$w); $r02 = 2*($x*$z+$y*$w)
  $r10 = 2*($x*$y+$z*$w);   $r11 = 1-2*($x*$x+$z*$z); $r12 = 2*($y*$z-$x*$w)
  $r20 = 2*($x*$z-$y*$w);   $r21 = 2*($y*$z+$x*$w);   $r22 = 1-2*($x*$x+$y*$y)
  $m = New-Object double[] 16
  $m[0]=$r00*$s[0]; $m[1]=$r10*$s[0]; $m[2]=$r20*$s[0]; $m[3]=0
  $m[4]=$r01*$s[1]; $m[5]=$r11*$s[1]; $m[6]=$r21*$s[1]; $m[7]=0
  $m[8]=$r02*$s[2]; $m[9]=$r12*$s[2]; $m[10]=$r22*$s[2]; $m[11]=0
  $m[12]=$t[0]; $m[13]=$t[1]; $m[14]=$t[2]; $m[15]=1
  return $m
}

foreach ($p in $Paths) {
  $j = Read-Json $p
  $worldOf = @{}

  # build parent map from children lists
  $parent = @{}
  for ($i = 0; $i -lt $j.nodes.Count; $i++) {
    if ($j.nodes[$i].children) { foreach ($c in $j.nodes[$i].children) { $parent[[int]$c] = $i } }
  }

  $meshPts = @{}
  for ($i = 0; $i -lt $j.nodes.Count; $i++) {
    $n = $j.nodes[$i]
    if ($null -eq $n.mesh) { continue }
    # accumulate world matrix up the chain
    $w = Local $n
    $cur = $i
    while ($parent.ContainsKey($cur)) {
      $cur = $parent[$cur]
      $w = Mul (Local $j.nodes[$cur]) $w
    }
    $meshIndex = [int]$n.mesh
    foreach ($pr in $j.meshes[$meshIndex].primitives) {
      $a = $j.accessors[$pr.attributes.POSITION]
      if (-not $a.min -or -not $a.max) { continue }
      for ($bx = 0; $bx -lt 2; $bx++) { for ($by = 0; $by -lt 2; $by++) { for ($bz = 0; $bz -lt 2; $bz++) {
        $px = if ($bx) { [double]$a.max[0] } else { [double]$a.min[0] }
        $py = if ($by) { [double]$a.max[1] } else { [double]$a.min[1] }
        $pz = if ($bz) { [double]$a.max[2] } else { [double]$a.min[2] }
        $wx = $w[0]*$px + $w[4]*$py + $w[8]*$pz + $w[12]
        $wy = $w[1]*$px + $w[5]*$py + $w[9]*$pz + $w[13]
        $wz = $w[2]*$px + $w[6]*$py + $w[10]*$pz + $w[14]
        if ($meshPts.ContainsKey('n')) { } else { $meshPts['n'] = 0 }
        if (-not $meshPts.ContainsKey('min')) { $meshPts['min'] = @([double]::MaxValue,[double]::MaxValue,[double]::MaxValue); $meshPts['max'] = @([double]::MinValue,[double]::MinValue,[double]::MinValue) }
        if ($wx -lt $meshPts['min'][0]) { $meshPts['min'][0] = $wx }
        if ($wy -lt $meshPts['min'][1]) { $meshPts['min'][1] = $wy }
        if ($wz -lt $meshPts['min'][2]) { $meshPts['min'][2] = $wz }
        if ($wx -gt $meshPts['max'][0]) { $meshPts['max'][0] = $wx }
        if ($wy -gt $meshPts['max'][1]) { $meshPts['max'][1] = $wy }
        if ($wz -gt $meshPts['max'][2]) { $meshPts['max'][2] = $wz }
      } } }
    }
  }
  $name = Split-Path $p -Leaf
  if (-not $meshPts.ContainsKey('min')) { "=== $name ===`n  no POSITION bbox"; continue }
  $mn = $meshPts['min']; $mx = $meshPts['max']
  "=== $name ==="
  "  world size : {0:N3} x {1:N3} x {2:N3}" -f ($mx[0]-$mn[0]), ($mx[1]-$mn[1]), ($mx[2]-$mn[2])
  "  world min  : {0:N3}, {1:N3}, {2:N3}" -f $mn[0], $mn[1], $mn[2]
  "  world max  : {0:N3}, {1:N3}, {2:N3}" -f $mx[0], $mx[1], $mx[2]
}
