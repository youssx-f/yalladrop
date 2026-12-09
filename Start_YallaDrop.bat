@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

title YallaDrop - Auto Setup & Launcher

:: Ensure standard Node.js install directory is on PATH
if exist "C:\Program Files\nodejs\node.exe" (
    set "PATH=C:\Program Files\nodejs;%PATH%"
)

:: Default database & server settings (overridden automatically by .env if present)
set "PORT=3000"
set "DB_SERVER=localhost"
set "DB_INSTANCE=SQLEXPRESS"
set "DB_DATABASE=LocalDeliveryMarketplace_Team_78"
set "DB_USE_WINDOWS_AUTH=true"
set "DB_USER=sa"
set "DB_PASSWORD="

if exist ".env" (
    for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
        set "K=%%A"
        set "V=%%B"
        if not "!K!"=="" if not "!K:~0,1!"=="#" (
            set "!K!=!V!"
        )
    )
)

if "%DB_INSTANCE%"=="" (
    set "SQL_TARGET=%DB_SERVER%"
) else (
    if /I "%DB_SERVER%"=="localhost" (
        set "SQL_TARGET=lpc:%DB_SERVER%\%DB_INSTANCE%"
    ) else (
        set "SQL_TARGET=%DB_SERVER%\%DB_INSTANCE%"
    )
)

if /I "%DB_USE_WINDOWS_AUTH%"=="true" (
    set "SQL_AUTH=-E"
) else (
    set "SQL_AUTH=-U %DB_USER% -P %DB_PASSWORD%"
)

echo ============================================================
echo   YallaDrop - Automatic Database ^& Web App Launcher
echo   SQL Server : %SQL_TARGET%
echo   Database   : %DB_DATABASE%
echo ============================================================
echo.

where sqlcmd >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [1/3] Checking database "%DB_DATABASE%" on %SQL_TARGET%...
    for /f %%R in ('sqlcmd -S "%SQL_TARGET%" %SQL_AUTH% -C -h -1 -W -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM sys.databases WHERE name = N'%DB_DATABASE%';"') do set "DB_EXISTS=%%R"

    if "!DB_EXISTS!"=="0" (
        echo       Database not found. Creating and seeding "%DB_DATABASE%" automatically...
        if exist "MS3_Database_Solution.sql" (
            :: Note: MS3_Database_Solution.sql already runs EXEC createAllTables internally
            sqlcmd -S "%SQL_TARGET%" %SQL_AUTH% -C -i "MS3_Database_Solution.sql"
        )
        if exist "seed_data.sql" (
            sqlcmd -S "%SQL_TARGET%" %SQL_AUTH% -C -d "%DB_DATABASE%" -i "seed_data.sql"
        )
    ) else (
        echo       Database "%DB_DATABASE%" is ready.
    )

    if exist "Team_78.sql" (
        echo       Syncing helper views and stored procedures from Team_78.sql...
        sqlcmd -S "%SQL_TARGET%" %SQL_AUTH% -C -d "%DB_DATABASE%" -i "Team_78.sql" >nul
    )
) else (
    echo [1/3] sqlcmd not in PATH - server will sync Team_78.sql automatically on startup.
)

if not exist "node_modules\" (
    echo [2/3] Installing Node.js packages for the first time...
    call npm.cmd install
) else (
    echo [2/3] Node.js packages already installed.
)

echo [3/3] Starting YallaDrop server and opening http://localhost:%PORT% ...
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%"
call npm.cmd start
pause
