$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$executable = Join-Path $backend 'build\gateway_cpp_backend.exe'
$database = Join-Path $backend 'smoke-test.db'
$stdout = Join-Path $backend 'smoke-test.out.log'
$stderr = Join-Path $backend 'smoke-test.err.log'
$oldDatabasePath = $env:GATEWAY_DB_PATH
$oldAdminUsername = $env:GATEWAY_ADMIN_USERNAME
$oldAdminPassword = $env:GATEWAY_ADMIN_PASSWORD

function Assert-True($condition, $message) {
    if (-not $condition) { throw "FAILED: $message" }
}

function Invoke-Api($path, $method = 'GET', $body = $null, $token = $null) {
    $headers = @{}
    if ($token) { $headers.Authorization = "Bearer $token" }
    $arguments = @{
        Uri = "http://127.0.0.1:18080$path"
        Method = $method
        Headers = $headers
        TimeoutSec = 10
    }
    if ($null -ne $body) {
        $arguments.ContentType = 'application/json; charset=utf-8'
        $arguments.Body = ($body | ConvertTo-Json -Depth 6 -Compress)
    }
    Invoke-RestMethod @arguments
}

Remove-Item -LiteralPath $database, $stdout, $stderr -Force -ErrorAction SilentlyContinue
$env:GATEWAY_DB_PATH = $database
$env:GATEWAY_ADMIN_USERNAME = 'rootadmin'
$env:GATEWAY_ADMIN_PASSWORD = 'secret-pass'
$process = Start-Process -FilePath $executable -WorkingDirectory $backend `
    -RedirectStandardOutput $stdout -RedirectStandardError $stderr `
    -WindowStyle Hidden -PassThru

try {
    $ready = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        try {
            $health = Invoke-Api '/api/health'
            if ($health.ok) { $ready = $true; break }
        } catch {
            Start-Sleep -Milliseconds 200
        }
    }
    Assert-True $ready 'backend did not become ready'

    try {
        Invoke-Api '/api/bootstrap' | Out-Null
        throw 'FAILED: bootstrap accepted an unauthenticated request'
    } catch {
        if ($_.Exception.Message -like 'FAILED:*') { throw }
        Assert-True ([int]$_.Exception.Response.StatusCode -eq 401) 'bootstrap should return 401'
    }

    try {
        Invoke-Api '/api/auth/login' 'POST' @{
            username = 'admin'; password = '123456'; role = 'admin'
        } | Out-Null
        throw 'FAILED: default admin credentials worked after custom admin config'
    } catch {
        if ($_.Exception.Message -like 'FAILED:*') { throw }
        Assert-True ([int]$_.Exception.Response.StatusCode -eq 401) 'default admin credentials should return 401'
    }

    $admin = Invoke-Api '/api/auth/login' 'POST' @{
        username = 'rootadmin'; password = 'secret-pass'; role = 'admin'
    }
    Assert-True (-not [string]::IsNullOrWhiteSpace($admin.token)) 'admin login did not return a token'

    $adminData = Invoke-Api '/api/bootstrap' 'GET' $null $admin.token
    Assert-True ($adminData.users.Count -eq 3) 'admin should see all seeded users'

    try {
        Invoke-Api '/api/auth/login' 'POST' @{
            username = 'zhangsan'; password = 'wrong-password'; role = 'user'
        } | Out-Null
        throw 'FAILED: wrong user password was accepted'
    } catch {
        if ($_.Exception.Message -like 'FAILED:*') { throw }
        Assert-True ([int]$_.Exception.Response.StatusCode -eq 401) 'wrong user password should return 401'
    }

    $user = Invoke-Api '/api/auth/login' 'POST' @{
        username = 'zhangsan'; password = '123456'; role = 'user'
    }
    $userData = Invoke-Api '/api/bootstrap' 'GET' $null $user.token
    Assert-True ($userData.users.Count -eq 1) 'normal user should only receive their own profile'

    try {
        Invoke-Api '/api/users' 'POST' @{
            username = 'badlevel'; password = '123456'; level = '超级用户'
            balance = 10; defaultModelId = 'qwen'
        } $admin.token | Out-Null
        throw 'FAILED: invalid user level was accepted'
    } catch {
        if ($_.Exception.Message -like 'FAILED:*') { throw }
        Assert-True ([int]$_.Exception.Response.StatusCode -eq 400) 'invalid user level should return 400'
    }

    try {
        Invoke-Api '/api/users/zhangsan/recharge' 'POST' @{ amount = -1 } $user.token | Out-Null
        throw 'FAILED: negative recharge was accepted'
    } catch {
        if ($_.Exception.Message -like 'FAILED:*') { throw }
        Assert-True ([int]$_.Exception.Response.StatusCode -eq 400) 'negative recharge should return 400'
    }

    Invoke-Api '/api/models/kimi/toggle' 'POST' $null $admin.token | Out-Null
    try {
        Invoke-Api '/api/users/zhangsan/default-model' 'POST' @{ modelId = 'kimi' } $user.token | Out-Null
        throw 'FAILED: disabled model was accepted as a default model'
    } catch {
        if ($_.Exception.Message -like 'FAILED:*') { throw }
        Assert-True ([int]$_.Exception.Response.StatusCode -eq 400) 'disabled default model should return 400'
    }

    try {
        Invoke-Api '/api/models' 'POST' @{
            name = 'Forbidden'; provider = 'Test'; type = '文本模型'
            inputPrice = 0.1; outputPrice = 0.1; priority = 1
        } $user.token | Out-Null
        throw 'FAILED: normal user accessed an admin endpoint'
    } catch {
        if ($_.Exception.Message -like 'FAILED:*') { throw }
        Assert-True ([int]$_.Exception.Response.StatusCode -eq 403) 'admin endpoint should return 403'
    }

    $call = Invoke-Api '/api/ask/simulate' 'POST' @{
        username = 'zhangsan'; prompt = 'smoke test'
    } $user.token
    Assert-True ($call.record.totalTokens -gt 0) 'model call did not create a record'
    Assert-True ($call.remainingBalance -lt 100) 'model call did not deduct balance'

    Invoke-Api '/api/models/qwen' 'DELETE' $null $admin.token | Out-Null
    $afterDelete = Invoke-Api '/api/bootstrap' 'GET' $null $user.token
    Assert-True ([string]::IsNullOrEmpty($afterDelete.users[0].defaultModelId)) `
        'deleting a model did not clear the user default model'

    Write-Host 'Smoke test passed: auth, RBAC, billing, records, and model deletion are consistent.'
}
finally {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $database, $stdout, $stderr -Force -ErrorAction SilentlyContinue
    $env:GATEWAY_DB_PATH = $oldDatabasePath
    $env:GATEWAY_ADMIN_USERNAME = $oldAdminUsername
    $env:GATEWAY_ADMIN_PASSWORD = $oldAdminPassword
}
