$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $root
try {
    $maven = $env:ZHIJI_MAVEN
    $mvnRoot = Join-Path $HOME '.m2\wrapper\dists'
    if (-not $maven -and (Test-Path -LiteralPath $mvnRoot)) {
        $maven = Get-ChildItem -Path $mvnRoot -Filter mvn.cmd -Recurse -File |
            Where-Object { $_.FullName -match 'apache-maven-3\.9\.' } |
            Select-Object -First 1 -ExpandProperty FullName
    }
    if (-not $maven) { $maven = (Get-Command mvn.cmd -ErrorAction Stop).Source }
    if ($env:ZHIJI_JAVA) {
        $env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $env:ZHIJI_JAVA)
    } elseif (Test-Path -LiteralPath 'D:\IntelliJ IDEA 2025.1.3\jbr\bin\javac.exe') {
        $env:JAVA_HOME = 'D:\IntelliJ IDEA 2025.1.3\jbr'
    }
    if (-not (Test-Path -LiteralPath 'web/node_modules/.bin/vue-tsc.cmd')) {
        & npm.cmd --prefix web ci --cache "$env:LOCALAPPDATA\npm-cache" --no-audit --no-fund
        if ($LASTEXITCODE) { throw 'Dependency installation failed.' }
    }
    & npm.cmd --prefix web run build
    if ($LASTEXITCODE) { throw 'Frontend build failed.' }
    & $maven -B -ntp -f server/pom.xml clean package
    if ($LASTEXITCODE) { throw 'Backend build or tests failed.' }
    New-Item -ItemType Directory -Force -Path output | Out-Null
    Copy-Item -LiteralPath 'server/target/zhiji.jar' -Destination 'output/zhiji.jar' -Force
    Write-Output 'Packaged output/zhiji.jar'
} finally {
    Pop-Location
}
