param([Parameter(Mandatory=$true, ValueFromRemainingArguments=$true)][string[]]$Paths)

# GLB audit: read 12-byte header + JSON chunk only, never touch texture bytes.
# ASCII-only source so Windows PowerShell 5.1 (ANSI codepage) can parse it.

function Read-GlbJson([string]$path) {
  $fs = [System.IO.File]::OpenRead($path)
  try {
    $br = New-Object System.IO.BinaryReader($fs)
    $magic = $br.ReadUInt32()
    if ($magic -ne 0x46546C67) { throw "not a GLB (magic=$magic)" }
    $ver = $br.ReadUInt32(); $total = $br.ReadUInt32()
    $len = $br.ReadUInt32(); $type = $br.ReadUInt32()
    $bytes = $br.ReadBytes([int]$len)
    $json = [System.Text.Encoding]::UTF8.GetString($bytes).TrimEnd([char]0x20, [char]0)
    return @{ version = $ver; total = $total; json = ($json | ConvertFrom-Json) }
  } finally { $fs.Dispose() }
}

foreach ($p in $Paths) {
  if (-not (Test-Path $p)) { "MISSING: $p"; continue }
  $name = Split-Path $p -Leaf
  $mb = [math]::Round((Get-Item $p).Length / 1MB, 2)
  try { $g = Read-GlbJson $p } catch { "FAIL $name : $($_.Exception.Message)"; continue }
  $j = $g.json

  $tris = 0; $prims = 0; $verts = 0
  foreach ($m in $j.meshes) {
    foreach ($pr in $m.primitives) {
      $prims++
      if ($null -ne $pr.indices) { $tris += [int]($j.accessors[$pr.indices].count / 3) }
      elseif ($null -ne $pr.attributes.POSITION) { $tris += [int]($j.accessors[$pr.attributes.POSITION].count / 3) }
      if ($null -ne $pr.attributes.POSITION) { $verts += [int]$j.accessors[$pr.attributes.POSITION].count }
    }
  }

  $min = @([double]::MaxValue, [double]::MaxValue, [double]::MaxValue)
  $max = @([double]::MinValue, [double]::MinValue, [double]::MinValue)
  foreach ($m in $j.meshes) { foreach ($pr in $m.primitives) {
    if ($null -ne $pr.attributes.POSITION) {
      $a = $j.accessors[$pr.attributes.POSITION]
      if ($a.min -and $a.max) {
        for ($i = 0; $i -lt 3; $i++) {
          if ($a.min[$i] -lt $min[$i]) { $min[$i] = $a.min[$i] }
          if ($a.max[$i] -gt $max[$i]) { $max[$i] = $a.max[$i] }
        }
      }
    }
  } }
  $size = "n/a"
  if ($min[0] -ne [double]::MaxValue) { $size = "{0:N2} x {1:N2} x {2:N2} m" -f ($max[0]-$min[0]), ($max[1]-$min[1]), ($max[2]-$min[2]) }

  $anims = "none"; $animN = 0
  if ($j.animations) { $animN = @($j.animations).Count; $anims = (@($j.animations) | ForEach-Object { $_.name }) -join ' | ' }
  $skinN = 0; $jointN = 0
  if ($j.skins) { $skinN = @($j.skins).Count; $jointN = (@($j.skins) | ForEach-Object { @($_.joints).Count } | Measure-Object -Sum).Sum }
  $ext = '-'; if ($j.extensionsUsed) { $ext = (@($j.extensionsUsed) -join ', ') }
  $imgN = 0; if ($j.images) { $imgN = @($j.images).Count }
  $matN = 0; if ($j.materials) { $matN = @($j.materials).Count }
  $meshN = 0; if ($j.meshes) { $meshN = @($j.meshes).Count }
  $nodeN = 0; if ($j.nodes) { $nodeN = @($j.nodes).Count }
  $sceneN = 0; if ($j.scenes) { $sceneN = @($j.scenes).Count }

  ""
  "=== $name ==="
  "  file      : {0:N2} MB  (glTF v{1}, header total {2:N0} B)" -f $mb, $g.version, $g.total
  "  triangles : {0:N0}   (verts {1:N0}, primitives {2})" -f $tris, $verts, $prims
  "  mesh/node : {0} mesh / {1} node / {2} scene" -f $meshN, $nodeN, $sceneN
  "  skin      : {0} skin / {1} joints" -f $skinN, $jointN
  "  anims     : {0} -> {1}" -f $animN, $anims
  "  mat/image : {0} mat / {1} image" -f $matN, $imgN
  "  bbox      : {0}" -f $size
  "  exts      : {0}" -f $ext
}
