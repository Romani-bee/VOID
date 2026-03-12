# Сборка APK. -Quick = только Gradle (без npm build/sync), если уже делали "кот"
param([switch]$Quick)
$javaPaths = @(
    "C:\Program Files\Eclipse Adoptium\jdk-17.0.18.8-hotspot",
    (Get-ChildItem "C:\Program Files\Eclipse Adoptium\jdk-*" -ErrorAction SilentlyContinue | Select-Object -First 1).FullName,
    (Get-ChildItem "C:\Program Files\Android\Android Studio\jbr" -ErrorAction SilentlyContinue).FullName
)
foreach ($p in $javaPaths) {
    if ($p -and (Test-Path "$p\bin\java.exe")) {
        $env:JAVA_HOME = $p
        $env:Path = "$env:JAVA_HOME\bin;$env:Path"
        break
    }
}
if (-not $env:JAVA_HOME) {
    Write-Error "Java (JDK 17) не найдена. Установите Eclipse Temurin 17 и запустите снова."
    exit 1
}
Set-Location $PSScriptRoot
if (-not $Quick) {
    Write-Host "Полная сборка (build + sync + APK)..."
    npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    npx cap sync
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} else {
    Write-Host "Быстрый режим: только APK (запустите «кот» для обновления веба)."
}
Set-Location android
.\gradlew.bat assembleDebug --parallel --configuration-cache
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Set-Location ..
$apk = "android\app\build\outputs\apk\debug\app-debug.apk"
Copy-Item $apk -Destination "VOID-debug.apk" -Force
Write-Host ""
Write-Host "Done. APK: $PSScriptRoot\VOID-debug.apk"
