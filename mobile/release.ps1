param([string]$Gradle = '.\gradlew.bat')
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
$env:NODE_ENV='production'
$env:CI='1'
if (!$env:JAVA_HOME) { $env:JAVA_HOME="C:\Program Files\Android\Android Studio\jbr" }
if (!$env:ANDROID_HOME) { $env:ANDROID_HOME="$env:LOCALAPPDATA\Android\Sdk" }
$tools="$env:ANDROID_HOME\build-tools\36.0.0"
$assets="modules\finpilot-model\android\src\main\assets"
foreach ($name in 'finbert.onnx','model.safetensors','vocab.txt'){
 if (!(Test-Path "$assets\$name")) { throw 'Run ml/export_android.py first' }
}
if (!(Test-Path 'android/app/build.gradle')) {
 node node_modules/expo/bin/cli prebuild --platform android --no-install
 if ($LASTEXITCODE) { throw 'Expo prebuild failed' }
}
Set-Location android
$config=(Get-Content ../app.json -Raw | ConvertFrom-Json).expo
$path='app/build.gradle'
$source=Get-Content $path -Raw
$source=$source -replace 'versionCode [0-9]+',("versionCode " + $config.android.versionCode)
$source=$source -replace 'versionName "[^"]+"',('versionName "' + $config.version + '"')
$source=$source -replace '(?s)(\brelease\s*\{[^{}]*?signingConfig )signingConfigs.debug','$1null'
if ($source -notmatch '(?s)\brelease\s*\{[^{}]*?signingConfig null') {throw 'Unexpected signing config'}
$source=$source.Replace('// extraPackagerArgs = []','extraPackagerArgs = ["--max-workers","1"]')
# Keep generated React Native object paths within Windows Ninja limits.
$source=$source.Replace('CMAKE_OBJECT_PATH_MAX=200','CMAKE_OBJECT_PATH_MAX=255')
if ($source -notmatch 'CMAKE_OBJECT_PATH_MAX') {
 $source=$source.Replace('defaultConfig {','defaultConfig {
        externalNativeBuild {
            cmake {
                arguments "-DCMAKE_OBJECT_PATH_MAX=255", "-DCMAKE_JOB_POOLS=compile_pool=1", "-DCMAKE_JOB_POOL_COMPILE=compile_pool"
            }
        }')
}
if ((Get-Content $path -Raw) -ne $source) {Set-Content $path $source -Encoding utf8NoBOM -NoNewline}
$env:CMAKE_BUILD_PARALLEL_LEVEL='1'
& $Gradle :app:assembleRelease --max-workers=1 --no-parallel -PreactNativeArchitectures=arm64-v8a '-Pkotlin.compiler.execution.strategy=in-process'
if ($LASTEXITCODE) { throw 'Android build failed' }
# Native ONNX uses JNI lookups. Fail before signing if R8 breaks these names.
$mapping='app/build/outputs/mapping/release/mapping.txt'
if (Test-Path $mapping) {
 foreach ($type in 'TensorInfo','OnnxJavaType','OnnxTensor','OrtSession','OnnxValue','TensorInfo$OnnxTensorType') {
  $entry="ai.onnxruntime.$type -> ai.onnxruntime.$type"+':'
  if (!(Select-String -Path $mapping -SimpleMatch $entry -Quiet)) { throw "ONNX binding missing or renamed: $type" }
 }
}
$unsigned='app\build\outputs\apk\release\app-release-unsigned.apk'
if (!(Test-Path $unsigned)) { throw 'Missing unsigned release' }
$keys="$env:USERPROFILE\.finpilot-signing"
$key="$keys\release.p12"
$pass="$keys\password.dpapi"
New-Item -ItemType Directory -Path $keys -Force | Out-Null
try {
 if (!(Test-Path $key) -and !(Test-Path $pass)) {
   $env:FINPILOT_STORE_PASS=[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
   ConvertTo-SecureString $env:FINPILOT_STORE_PASS -AsPlainText -Force | ConvertFrom-SecureString | Set-Content $pass
   & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -keystore $key -storetype PKCS12 -alias finpilot -storepass:env FINPILOT_STORE_PASS -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=FinPilot Android'
   if ($LASTEXITCODE) { throw 'Key creation failed' }
 }
 $secret=Get-Content $pass | ConvertTo-SecureString
 $env:FINPILOT_STORE_PASS=[System.Net.NetworkCredential]::new('', $secret).Password
 $dest="$PSScriptRoot\FinPilot-arm64.apk"
 & "$tools\apksigner.bat" sign --ks $key --ks-key-alias finpilot --ks-pass env:FINPILOT_STORE_PASS --out $dest $unsigned
 if ($LASTEXITCODE) { throw 'Signing failed' }
 & "$tools\apksigner.bat" verify --verbose --print-certs $dest
 if ($LASTEXITCODE) { throw 'Signature verification failed' }
 Get-FileHash $dest
} finally { Remove-Item Env:FINPILOT_STORE_PASS -ErrorAction SilentlyContinue }
} finally { Pop-Location }
