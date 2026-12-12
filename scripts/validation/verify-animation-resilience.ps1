
param(
    [string]$ProjectRoot = "D:\portfolio-upetha"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Utf8 = New-Object System.Text.UTF8Encoding($false)

$OriginalLocation = (Get-Location).Path
$OriginalNoColor = $env:NO_COLOR
$OriginalForceColor = $env:FORCE_COLOR

$ExpectedLockHash = "40BFB8B0FB405F9497879F9D59C3472CE144F827FA2E5B4E93FCC846239ACFCF"

$ExpectedInventory = [ordered]@{
    "tests/unit/animation.test.ts" = 82
    "tests/unit/animation-components.test.tsx" = 81
    "tests/unit/animation-store.test.tsx" = 74
    "tests/unit/navigation-resilience.test.tsx" = 58
    "tests/unit/animation-lifecycle.test.tsx" = 45
    "tests/unit/navigation.test.ts" = 41
    "tests/unit/theme-resilience.test.tsx" = 39
    "tests/unit/browser-media-query.test.ts" = 30
    "tests/unit/sidebar-snapshot-purity.test.tsx" = 30
    "tests/unit/animation-store-resilience.test.tsx" = 26
    "tests/unit/animation-observer-resilience.test.tsx" = 18
}

$ExpectedTotal = [int](
    ($ExpectedInventory.Values | Measure-Object -Sum).Sum
)

$script:Results = @()
$FinalExitCode = 1

try {
    Set-Location -LiteralPath $ProjectRoot

    $ProjectRoot = (Get-Location).Path

    $env:NO_COLOR = "1"
    $env:FORCE_COLOR = "0"

    $Timestamp = Get-Date -Format "yyyyMMdd-HHmmss-fff"

    $ReportDirectory = Join-Path `
        $ProjectRoot `
        "docs\reports\resilience-validation-$Timestamp"

    New-Item `
        -ItemType Directory `
        -Path $ReportDirectory `
        -Force | Out-Null

    $Report = Join-Path `
        $ReportDirectory `
        "RESILIENCE-VALIDATION.txt"

    [System.IO.File]::WriteAllText(
        $Report,
        "",
        $Utf8
    )

    function Write-Report {
        param(
            [AllowEmptyString()]
            [string]$Message
        )

        Write-Host $Message

        [System.IO.File]::AppendAllText(
            $Report,
            $Message + [Environment]::NewLine,
            $Utf8
        )
    }

    function Add-Check {
        param(
            [string]$Name,
            [bool]$Passed,
            [string]$Details = ""
        )

        $script:Results += [PSCustomObject]@{
            Name = $Name
            Passed = $Passed
            Details = $Details
        }

        $Status = if ($Passed) {
            "PASS"
        }
        else {
            "FAIL"
        }

        Write-Report "[$Status] $Name"

        if ($Details) {
            Write-Report "       $Details"
        }
    }

    function Assert-Check {
        param(
            [string]$Name,
            [bool]$Passed,
            [string]$Details = ""
        )

        Add-Check `
            -Name $Name `
            -Passed $Passed `
            -Details $Details

        if (-not $Passed) {
            throw "Acceptance check failed: $Name"
        }
    }

    function Invoke-Git {
        param(
            [string[]]$Arguments
        )

        $Output = @(& git.exe @Arguments)
        $ExitCode = $LASTEXITCODE

        if ($ExitCode -ne 0) {
            throw (
                "Git command failed: " +
                ($Arguments -join " ")
            )
        }

        return $Output
    }

    function Invoke-NativeProcess {
        param(
            [string]$Command,

            [int]$TimeoutMilliseconds = 300000
        )

        $Process = New-Object `
            System.Diagnostics.Process

        try {
            $StartInfo = New-Object `
                System.Diagnostics.ProcessStartInfo

            $StartInfo.FileName = $env:ComSpec

            $StartInfo.Arguments = (
                '/d /s /c "' + $Command + '"'
            )

            $StartInfo.WorkingDirectory = $ProjectRoot
            $StartInfo.UseShellExecute = $false
            $StartInfo.RedirectStandardOutput = $true
            $StartInfo.RedirectStandardError = $true
            $StartInfo.CreateNoWindow = $true

            $StartInfo.StandardOutputEncoding = `
                [System.Text.Encoding]::UTF8

            $StartInfo.StandardErrorEncoding = `
                [System.Text.Encoding]::UTF8

            $Process.StartInfo = $StartInfo

            if (-not $Process.Start()) {
                throw "Unable to start native process."
            }

            $OutputTask = `
                $Process.StandardOutput.ReadToEndAsync()

            $ErrorTask = `
                $Process.StandardError.ReadToEndAsync()

            $Completed = $Process.WaitForExit(
                $TimeoutMilliseconds
            )

            if (-not $Completed) {
                $ProcessId = $Process.Id

                try {
                    & taskkill.exe `
                        /PID $ProcessId `
                        /T `
                        /F 2>&1 | Out-Null
                }
                catch {
                    try {
                        if (-not $Process.HasExited) {
                            $Process.Kill()
                        }
                    }
                    catch {
                        # Best-effort fallback cleanup.
                    }
                }

                return [PSCustomObject]@{
                    ExitCode = 124
                    Output = "PROCESS TIMED OUT"
                    TimedOut = $true
                }
            }

            $ExitCode = $Process.ExitCode

            $StreamsCompleted = `
                [System.Threading.Tasks.Task]::WaitAll(
                    [System.Threading.Tasks.Task[]]@(
                        $OutputTask,
                        $ErrorTask
                    ),
                    10000
                )

            if (-not $StreamsCompleted) {
                return [PSCustomObject]@{
                    ExitCode = 124
                    Output = "OUTPUT STREAM TIMEOUT"
                    TimedOut = $true
                }
            }

            $Output = (
                $OutputTask.GetAwaiter().GetResult() +
                [Environment]::NewLine +
                $ErrorTask.GetAwaiter().GetResult()
            ) -replace '\x1B\[[0-?]*[ -/]*[@-~]', ''

            return [PSCustomObject]@{
                ExitCode = $ExitCode
                Output = $Output
                TimedOut = $false
            }
        }
        finally {
            $Process.Dispose()
        }
    }

    function Invoke-Validation {
        param(
            [string]$Name,
            [string]$Command,
            [int]$ExpectedExitCode = 0
        )

        Write-Report ""
        Write-Report "COMMAND: $Command"

        $Result = Invoke-NativeProcess `
            -Command $Command

        Write-Report $Result.Output

        Assert-Check `
            -Name $Name `
            -Passed (
                (-not $Result.TimedOut) -and
                ($Result.ExitCode -eq $ExpectedExitCode)
            ) `
            -Details (
                "Exit code: $($Result.ExitCode); " +
                "Expected: $ExpectedExitCode"
            )
    }

    function Get-SourceInventory {
        $Tracked = @(
            Invoke-Git -Arguments @("ls-files")
        )

        $Untracked = @(
            Invoke-Git -Arguments @(
                "ls-files",
                "--others",
                "--exclude-standard"
            )
        )

        return @(
            ($Tracked + $Untracked) |
                Sort-Object -Unique
        )
    }

    function Get-SourceHashes {
        param(
            [string[]]$Files
        )

        $Hashes = @{}

        foreach ($File in $Files) {
            if (-not (
                Test-Path `
                    -LiteralPath $File `
                    -PathType Leaf
            )) {
                throw "Required source file missing: $File"
            }

            $Hashes[$File] = (
                Get-FileHash `
                    -LiteralPath $File `
                    -Algorithm SHA256
            ).Hash
        }

        return $Hashes
    }

    function Invoke-VitestValidation {
        param(
            [string]$Name,

            [System.Collections.IDictionary]$Inventory,

            [string]$ResultFile,

            [switch]$CompleteRegression
        )

        Write-Report ""
        Write-Report "TEST GROUP: $Name"

        $JsonPath = Join-Path `
            $ReportDirectory `
            $ResultFile

        $ExpectedTests = [int](
            ($Inventory.Values | Measure-Object -Sum).Sum
        )

        $ExpectedFiles = @($Inventory.Keys)

        $Arguments = ""

        if (-not $CompleteRegression) {
            $Arguments = (
                $ExpectedFiles |
                    ForEach-Object {
                        '"' + $_ + '"'
                    }
            ) -join " "
        }

        $Command = (
            'npx.cmd --no-install vitest run ' +
            $Arguments +
            ' --reporter=json' +
            ' --outputFile="' +
            $JsonPath +
            '"'
        )

        Write-Report "COMMAND: $Command"

        $Result = Invoke-NativeProcess `
            -Command $Command

        Write-Report $Result.Output

        Assert-Check `
            -Name "$Name process execution" `
            -Passed (
                (-not $Result.TimedOut) -and
                ($Result.ExitCode -eq 0)
            )

        Assert-Check `
            -Name "$Name JSON report exists" `
            -Passed (
                Test-Path `
                    -LiteralPath $JsonPath `
                    -PathType Leaf
            )

        $Json = Get-Content `
            -LiteralPath $JsonPath `
            -Raw `
            -Encoding UTF8 |
            ConvertFrom-Json

        $RequiredFields = @(
            "success",
            "numTotalTests",
            "numPassedTests",
            "numFailedTests",
            "numPendingTests",
            "numTodoTests",
            "testResults"
        )

        foreach ($Field in $RequiredFields) {
            if (
                $Json.PSObject.Properties.Name `
                    -notcontains $Field
            ) {
                throw "Missing Vitest JSON field: $Field"
            }
        }

        $TestFiles = @($Json.testResults)

        Assert-Check `
            -Name "$Name aggregate acceptance" `
            -Passed (
                ($Json.success -eq $true) -and
                ($Json.numTotalTests -eq $ExpectedTests) -and
                ($Json.numPassedTests -eq $ExpectedTests) -and
                ($Json.numFailedTests -eq 0) -and
                ($Json.numPendingTests -eq 0) -and
                ($Json.numTodoTests -eq 0) -and
                ($TestFiles.Count -eq $ExpectedFiles.Count)
            ) `
            -Details (
                "Passed: $($Json.numPassedTests)/" +
                "$ExpectedTests; " +
                "Files: $($TestFiles.Count)/" +
                "$($ExpectedFiles.Count)"
            )

        $ActualInventory = @{}
        $Identities = @()

        $RootPrefix = (
            $ProjectRoot.TrimEnd('\', '/') +
            [System.IO.Path]::DirectorySeparatorChar
        )

        foreach ($TestFile in $TestFiles) {
            $AbsolutePath = [System.IO.Path]::GetFullPath(
                [string]$TestFile.name
            )

            if (-not $AbsolutePath.StartsWith(
                $RootPrefix,
                [System.StringComparison]::OrdinalIgnoreCase
            )) {
                throw "Unexpected test path: $AbsolutePath"
            }

            $RelativePath = $AbsolutePath.Substring(
                $RootPrefix.Length
            ).Replace('\', '/')

            if ($ActualInventory.ContainsKey($RelativePath)) {
                throw "Duplicate test file: $RelativePath"
            }

            if (-not $Inventory.Contains($RelativePath)) {
                throw "Unexpected test file: $RelativePath"
            }

            $Assertions = @($TestFile.assertionResults)

            $ActualInventory[$RelativePath] = `
                $Assertions.Count

            Assert-Check `
                -Name "$Name file: $RelativePath" `
                -Passed (
                    ($TestFile.status -eq "passed") -and
                    (
                        $Assertions.Count -eq
                        [int]$Inventory[$RelativePath]
                    )
                ) `
                -Details (
                    "$($Assertions.Count)/" +
                    "$($Inventory[$RelativePath])"
                )

            foreach ($Assertion in $Assertions) {
                if ($Assertion.status -ne "passed") {
                    throw (
                        "Non-passing assertion: " +
                        $Assertion.fullName
                    )
                }

                if ([string]::IsNullOrWhiteSpace(
                    [string]$Assertion.fullName
                )) {
                    throw "Empty scenario identity."
                }

                $Identities += (
                    "$RelativePath::$($Assertion.fullName)"
                )
            }
        }

        $MissingFiles = @(
            $ExpectedFiles |
                Where-Object {
                    -not $ActualInventory.ContainsKey($_)
                }
        )

        Assert-Check `
            -Name "$Name exact file inventory" `
            -Passed ($MissingFiles.Count -eq 0)

        $UniqueIdentities = @(
            $Identities |
                Sort-Object -CaseSensitive -Unique
        )

        Assert-Check `
            -Name "$Name unique scenario identities" `
            -Passed (
                ($Identities.Count -eq $ExpectedTests) -and
                ($UniqueIdentities.Count -eq $ExpectedTests)
            ) `
            -Details (
                "$($UniqueIdentities.Count)/$ExpectedTests"
            )
    }

    Write-Report "ANIMATION RESILIENCE VALIDATION"
    Write-Report "Batch: 24.7.3.12"
    Write-Report "Generated: $((Get-Date).ToString('o'))"
    Write-Report "Project: $ProjectRoot"
    Write-Report "PowerShell: $($PSVersionTable.PSVersion)"
    Write-Report "Expected unit tests: $ExpectedTotal"
    Write-Report "Expected test files: $($ExpectedInventory.Count)"

    Assert-Check `
        -Name "Repository exists" `
        -Passed (Test-Path -LiteralPath ".git")

    Assert-Check `
        -Name "Validation reports are Git ignored" `
        -Passed (
            $null -ne (
                & git.exe check-ignore `
                    "docs/reports/resilience-validation-$Timestamp/RESILIENCE-VALIDATION.txt"
            )
        )

    $HeadBefore = (
        Invoke-Git -Arguments @("rev-parse", "HEAD")
    ).Trim()

    $BranchBefore = (
        Invoke-Git -Arguments @(
            "branch",
            "--show-current"
        )
    ).Trim()

    $StatusBefore = @(
        Invoke-Git -Arguments @(
            "status",
            "--porcelain=v1",
            "--untracked-files=all"
        )
    )

    $IndexBefore = @(
        Invoke-Git -Arguments @(
            "ls-files",
            "--stage"
        )
    )

    $SourceFilesBefore = @(Get-SourceInventory)

    $HashesBefore = Get-SourceHashes `
        -Files $SourceFilesBefore

    $LockBefore = (
        Get-FileHash `
            -LiteralPath "package-lock.json" `
            -Algorithm SHA256
    ).Hash

    Assert-Check `
        -Name "Initial dependency lock integrity" `
        -Passed ($LockBefore -eq $ExpectedLockHash)

    Write-Report "Protected source files: $($SourceFilesBefore.Count)"

    Invoke-Validation `
        -Name "Native success exit self-test" `
        -Command "exit /b 0"

    Invoke-Validation `
        -Name "Native failure exit self-test" `
        -Command "exit /b 37" `
        -ExpectedExitCode 37

    Invoke-Validation `
        -Name "Node version" `
        -Command "node --version"

    Invoke-Validation `
        -Name "NPM version" `
        -Command "npm.cmd --version"

    Invoke-Validation `
        -Name "Test dependencies" `
        -Command (
            "npm.cmd ls vitest jsdom " +
            "@testing-library/react --depth=0"
        )

    Invoke-Validation `
        -Name "Repository formatting" `
        -Command "npx.cmd --no-install prettier --check ."

    Invoke-Validation `
        -Name "TypeScript compilation" `
        -Command "npx.cmd --no-install tsc --noEmit"

    Invoke-Validation `
        -Name "Strict ESLint" `
        -Command (
            "npx.cmd --no-install eslint . --max-warnings 0"
        )

    $StoreInventory = [ordered]@{
        "tests/unit/animation-store-resilience.test.tsx" = `
            $ExpectedInventory[
                "tests/unit/animation-store-resilience.test.tsx"
            ]
    }

    $ObserverInventory = [ordered]@{
        "tests/unit/animation-observer-resilience.test.tsx" = `
            $ExpectedInventory[
                "tests/unit/animation-observer-resilience.test.tsx"
            ]
    }

    $BaselineInventory = [ordered]@{}

    $BaselineFiles = @(
        "tests/unit/navigation.test.ts",
        "tests/unit/animation.test.ts",
        "tests/unit/animation-lifecycle.test.tsx",
        "tests/unit/animation-components.test.tsx",
        "tests/unit/animation-store.test.tsx"
    )

    foreach ($File in $BaselineFiles) {
        $BaselineInventory[$File] = `
            $ExpectedInventory[$File]
    }

    Invoke-VitestValidation `
        -Name "Animation store resilience" `
        -Inventory $StoreInventory `
        -ResultFile "store-resilience.json"

    Invoke-VitestValidation `
        -Name "Animation observer resilience" `
        -Inventory $ObserverInventory `
        -ResultFile "observer-resilience.json"

    Invoke-VitestValidation `
        -Name "Original unit baseline" `
        -Inventory $BaselineInventory `
        -ResultFile "original-baseline.json"

    Invoke-VitestValidation `
        -Name "Complete unit regression" `
        -Inventory $ExpectedInventory `
        -ResultFile "complete-unit.json" `
        -CompleteRegression

    Invoke-Validation `
        -Name "Working-tree diff integrity" `
        -Command "git diff --check"

    Invoke-Validation `
        -Name "Staged diff integrity" `
        -Command "git diff --cached --check"

    $SourceFilesAfter = @(Get-SourceInventory)

    $InventoryDifference = @(
        Compare-Object `
            -ReferenceObject $SourceFilesBefore `
            -DifferenceObject $SourceFilesAfter
    )

    Assert-Check `
        -Name "Source inventory preservation" `
        -Passed ($InventoryDifference.Count -eq 0)

    $HashesAfter = Get-SourceHashes `
        -Files $SourceFilesAfter

    $ChangedFiles = @(
        foreach ($File in $SourceFilesBefore) {
            if ($HashesBefore[$File] -ne $HashesAfter[$File]) {
                $File
            }
        }
    )

    Assert-Check `
        -Name "Source hash preservation" `
        -Passed ($ChangedFiles.Count -eq 0) `
        -Details (
            "Unexpected changes: " +
            "$($ChangedFiles.Count)"
        )

    $HashManifest = @(
        foreach ($File in $SourceFilesBefore) {
            [PSCustomObject]@{
                File = $File
                Before = $HashesBefore[$File]
                After = $HashesAfter[$File]
            }
        }
    )

    $ManifestPath = Join-Path `
        $ReportDirectory `
        "source-hashes.json"

    [System.IO.File]::WriteAllText(
        $ManifestPath,
        (ConvertTo-Json -InputObject $HashManifest -Depth 4),
        $Utf8
    )

    $LockAfter = (
        Get-FileHash `
            -LiteralPath "package-lock.json" `
            -Algorithm SHA256
    ).Hash

    Assert-Check `
        -Name "Final dependency lock integrity" `
        -Passed (
            ($LockAfter -eq $LockBefore) -and
            ($LockAfter -eq $ExpectedLockHash)
        )

    $HeadAfter = (
        Invoke-Git -Arguments @("rev-parse", "HEAD")
    ).Trim()

    $BranchAfter = (
        Invoke-Git -Arguments @(
            "branch",
            "--show-current"
        )
    ).Trim()

    $StatusAfter = @(
        Invoke-Git -Arguments @(
            "status",
            "--porcelain=v1",
            "--untracked-files=all"
        )
    )

    $IndexAfter = @(
        Invoke-Git -Arguments @(
            "ls-files",
            "--stage"
        )
    )

    Assert-Check `
        -Name "Git HEAD preservation" `
        -Passed ($HeadAfter -eq $HeadBefore)

    Assert-Check `
        -Name "Git branch preservation" `
        -Passed ($BranchAfter -ceq $BranchBefore)

    Assert-Check `
        -Name "Git status preservation" `
        -Passed (
            ($StatusBefore -join "`n") -ceq
            ($StatusAfter -join "`n")
        )

    Assert-Check `
        -Name "Git index preservation" `
        -Passed (
            ($IndexBefore -join "`n") -ceq
            ($IndexAfter -join "`n")
        )

    $FinalExitCode = 0
}
catch {
    $FinalExitCode = 1

    $FailureMessage = $_ | Out-String

    Write-Host $FailureMessage -ForegroundColor Red

    if (
        (Get-Variable -Name Report -ErrorAction SilentlyContinue) -and
        (Test-Path -LiteralPath $Report)
    ) {
        [System.IO.File]::AppendAllText(
            $Report,
            $FailureMessage + [Environment]::NewLine,
            $Utf8
        )
    }
}
finally {
    $env:NO_COLOR = $OriginalNoColor
    $env:FORCE_COLOR = $OriginalForceColor

    Set-Location -LiteralPath $OriginalLocation
}

$PassedChecks = @(
    $script:Results |
        Where-Object { $_.Passed }
).Count

$FailedChecks = @(
    $script:Results |
        Where-Object { -not $_.Passed }
).Count

$Accepted = (
    ($FinalExitCode -eq 0) -and
    ($FailedChecks -eq 0)
)

$Summary = @(
    "",
    "==================================================",
    "FINAL RESILIENCE VALIDATION SUMMARY",
    "==================================================",
    "Total checks: $($script:Results.Count)",
    "Passed checks: $PassedChecks",
    "Failed checks: $FailedChecks",
    "Expected complete unit tests: $ExpectedTotal",
    "Expected complete unit files: $($ExpectedInventory.Count)",
    "VALIDATION PASSED: $Accepted"
)

foreach ($Line in $Summary) {
    Write-Host $Line
}

if (
    (Get-Variable -Name Report -ErrorAction SilentlyContinue) -and
    (Test-Path -LiteralPath $Report)
) {
    [System.IO.File]::AppendAllText(
        $Report,
        ($Summary -join [Environment]::NewLine) +
        [Environment]::NewLine,
        $Utf8
    )

    Write-Host "Report: $Report"
}

if (-not $Accepted) {
    Write-Host "VALIDATION FAILED. DO NOT COMMIT." `
        -ForegroundColor Red

    exit 1
}

Write-Host "ALL RESILIENCE VALIDATION CHECKS PASSED" `
    -ForegroundColor Green

exit 0
