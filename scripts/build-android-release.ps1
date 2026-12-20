$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$signingDir = Join-Path $env:USERPROFILE '.android\the-coop-signing'
$keystore = Join-Path $signingDir 'upload.p12'
$passwordFile = Join-Path $signingDir 'upload-password.txt'
if (-not (Test-Path -LiteralPath $keystore) -or -not (Test-Path -LiteralPath $passwordFile)) {
    throw 'The Coop upload keystore or encrypted password is missing.'
}
if (-not $env:JAVA_HOME -or -not $env:ANDROID_HOME) {
    throw 'Set JAVA_HOME and ANDROID_HOME before building the Android release.'
}

$securePassword = Get-Content -LiteralPath $passwordFile -Raw | ConvertTo-SecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $env:COOP_UPLOAD_KEYSTORE = $keystore
    $env:COOP_UPLOAD_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    Push-Location $root
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'Web build failed.' }
        node 'node_modules\@capacitor\cli\bin\capacitor' sync android
        if ($LASTEXITCODE -ne 0) { throw 'Android sync failed.' }
        Push-Location 'android'
        try {
            .\gradlew.bat bundleRelease --no-daemon
            if ($LASTEXITCODE -ne 0) { throw 'Android release build failed.' }
        } finally {
            Pop-Location
        }
    } finally {
        Pop-Location
    }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    Remove-Item Env:\COOP_UPLOAD_KEYSTORE -ErrorAction SilentlyContinue
    Remove-Item Env:\COOP_UPLOAD_PASSWORD -ErrorAction SilentlyContinue
}
