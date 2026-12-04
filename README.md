# SpendWise

A student finance workspace built with Java 21, Spring Boot, MySQL and Chart.js. Record a campus lunch, see what remains until payday, split a shared bill down to the paise, and track progress toward a savings goal. The same web app runs on a laptop and a phone.

## Architecture

```mermaid
flowchart TD
  UI["Responsive HTML, CSS and JavaScript"] --> SEC["Spring Security session and CSRF filters"]
  SEC --> ACC["AccountApi"]
  SEC --> FIN["FinanceApi"]
  ACC --> SQL["MySQL via parameterized JDBC"]
  FIN --> SQL
  UI --> CALC["finance.js calculations"]
  CALC --> CHART["Chart.js dashboard"]
```

Spring Boot serves both the static files and JSON endpoints. On sign-in, Spring Security verifies the BCrypt hash and establishes a server-side session. Each finance endpoint derives the owner ID from the signed-in principal. The dashboard loads the account's records and computes its charts and summaries in the browser. Data survives application restarts. Sessions expire after 30 minutes of inactivity.

## Files in implementation order

```text
SpendWise/
├── pom.xml
├── .gitignore
├── src/main/resources/
│   ├── application.properties
│   ├── schema.sql
│   └── static/
│       ├── index.html
│       ├── styles.css
│       ├── finance.js
│       ├── app.js
│       ├── icon.svg
│       ├── icon-192.png
│       ├── icon-512.png
│       ├── manifest.webmanifest
│       └── sw.js
├── src/main/java/dev/spendwise/
│   ├── SpendWiseApplication.java
│   ├── SecurityConfig.java
│   ├── AccountApi.java
│   ├── ApiErrors.java
│   └── FinanceApi.java
├── src/test/java/dev/spendwise/FinanceApiTest.java
├── Dockerfile
├── docs/
│   ├── TESTING.md
│   └── PORTFOLIO.md
└── README.md
```

## Install on Windows

| Install | Selection | Check |
|---|---|---|
| Eclipse Temurin JDK 21 | Windows x64 **JDK** MSI. Enable PATH and JAVA_HOME. | `java -version` and `javac -version` |
| Apache Maven 3.9.x | Extract the binary ZIP to a stable folder, for example `C:\Tools\apache-maven-3.9.11`. Add its `bin` folder to your user PATH. | `mvn -version` shows Java 21 |
| MySQL Community Server 8.4 LTS | Install and configure a local server on port 3306. Start its Windows service. Keep the administrator password. Add the server's bin directory to PATH. | `mysql --version` |
| Git for Windows | Enable Git on the command line. | `git --version` |
| VS Code | Install **Extension Pack for Java** by Microsoft. Spring Boot Extension Pack is optional. | `code --version` |

Downloads: [Temurin](https://adoptium.net/temurin/releases/?version=21), [Maven](https://maven.apache.org/download.cgi), [MySQL](https://dev.mysql.com/downloads/mysql/), [Git](https://git-scm.com/downloads), [VS Code](https://code.visualstudio.com/download).

Open a new PowerShell terminal after changing PATH. Maven downloads Spring Web, Security, JDBC, Validation, Connector/J, Chart.js 4.4.8, and the test dependencies. The Boot 3.5.16 parent manages compatible Spring and driver versions. Node.js is optional for development. All runtime web assets are served locally by Spring.

## Create the database once

Open PowerShell and run:

```powershell
mysql -u root -p
```

In the MySQL prompt, execute:

```sql
CREATE DATABASE spendwise CHARACTER SET utf8mb4;
CREATE USER 'spendwise_app'@'localhost' IDENTIFIED BY RANDOM PASSWORD;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES ON spendwise.* TO 'spendwise_app'@'localhost';
EXIT;
```

Copy the generated app password into your password manager before exiting. The application creates its tables from `schema.sql` on startup. On subsequent starts it reuses the same database.

## Run in VS Code

Extract the ZIP and open the folder containing `pom.xml` using **File → Open Folder**. Open **Terminal → New Terminal** with PowerShell selected.

```powershell
$env:DB_USER = 'spendwise_app'
$env:DB_URL = 'jdbc:mysql://localhost:3306/spendwise'
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'MySQL app password' -AsSecureString)).Password
mvn clean verify
mvn spring-boot:run
```

Open [SpendWise locally](http://localhost:8080). Select **Create an account**, enter your name, email and a password of at least 10 characters. Record your first income and expense or use **Load practice transactions** in a separate empty account. Stop the server with Ctrl+C. The environment variables last for this terminal session. When you open another terminal, set them again. The app reads OS environment variables directly.

For macOS/Linux with Bash:

```bash
export DB_USER=spendwise_app
export DB_URL='jdbc:mysql://localhost:3306/spendwise'
read -rsp 'MySQL app password: ' DB_PASSWORD
echo
export DB_PASSWORD
mvn clean verify
mvn spring-boot:run
```

To run the packaged build, use `java -jar target/spendwise-1.0.0.jar` with the same environment. Open the Spring server URL even when editing HTML in VS Code. A separate frontend server cannot supply the session or API.

## Feature guide and calculation rules

- **Overview** shows an all-time balance and month-specific income, expenses and overall budget remaining. The month selector changes both charts. The five latest transactions always cover the entire account.
- **Transactions** records income or expenses dated today or earlier. Filter by text, type, category and exact date. CSV exports the visible result with quoted fields and spreadsheet-formula neutralization.
- **Budgets** stores one limit per month and category. Choose Overall for the dashboard card. Saving an existing month/category updates it. Alerts begin at 80%, with separate reached and exceeded states.
- **Pocket money** tracks a recurring monthly plan. All expenses from the most recent payday reduce the allowance. Short months clamp payday to their last day. Daily limit is the positive remainder divided by days until next payday, rounded down to whole paise. Record actual allowance receipts as income.
- **Split bills** divides an amount among the names provided, including your own if applicable. Extra paise go to the first names in input order. Select Pending to settle and Settled to reopen. Participants are labels within the owner's private account.
- **Savings goals** tracks contributions up to the target. A single conditional SQL update enforces the cap during concurrent requests. Goal contributions and bill settlements are tracking events. Only ledger entries affect cash balance.
- **Insights** derives the highest category, change against the previous calendar month and a suggestion from actual entries. A partial current month is compared with the previous month's entire recorded total. Shopping and leisure above 25% trigger a review suggestion. You can add or replace rules in `finance.js`.
- **PWA** supports installation in compatible browsers from the browser menu on HTTPS or localhost. Financial records require connectivity. The service worker supplies a reconnect message offline and skips caching private responses.
- The app uses INR and the Asia/Kolkata calendar. Money is stored as DECIMAL(12,2) in MySQL. Client calculations use integer paise.

## REST API

All paths below start with `/api`. Fetch `GET /session` for the CSRF token. Include it in the `X-CSRF-TOKEN` header on every mutation, including registration and login. Keep the session cookie. Refresh the token after sign-in and sign-out. All finance endpoints require an authenticated session.

| Method and path | Payload or result |
|---|---|
| GET /session | name (null when signed out), csrf |
| POST /register | name, email, password |
| POST /login | URL-encoded email and password |
| POST /logout | Ends session |
| GET /overview | entries, budgets, allowance, goals, bills, shares |
| POST /entries, PUT /entries/{id} | title, kind, category, amount, booked (YYYY-MM-DD) |
| DELETE /entries/{id} | Removes own entry |
| PUT /budgets | month (YYYY-MM), category, amount |
| PUT /allowance | payday (1–31), amount |
| POST /goals | title, target |
| POST /goals/{id}/deposits | amount |
| POST /bills | title, amount, friends (array) |
| PUT /shares/{id} | settled (boolean) |
| POST /demo | Adds five labelled transactions to an empty ledger |

## GitHub upload

Create an **empty** GitHub repository under your account. In the project folder:

```powershell
git init
git add .
git status --short
git commit -m "Build SpendWise student finance assistant"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/spendwise.git
git push -u origin main
```

Replace YOUR-USERNAME and sign in through Git Credential Manager when prompted. Check the staged files before committing. Keep database dumps, screenshots of real finances and credentials outside the repository.

## Deployment

For a first deployment, run **one** Spring application instance and a persistent MySQL 8.4 database. Choose a container host or VM with a database on a private network. Hosting costs depend on the provider. These steps also work on infrastructure you already control.

1. Provision the database and app user as above. Set the MySQL account host to match the app's private network identity. Restrict inbound database access to the app.
2. Build from the repository root with `docker build -t spendwise:1 .`. The multi-stage image runs the test suite, packages the JAR and runs it as a non-root user.
3. In the host's secret settings set DB_USER, DB_PASSWORD and DB_URL. Use a provider CA trusted by Java and a URL such as `jdbc:mysql://mysql.private.example:3306/spendwise?sslMode=VERIFY_IDENTITY`. Set COOKIE_SECURE=true for HTTPS. PORT defaults to 8080.
4. On a VM with these values exported, run `docker run -d --name spendwise --restart unless-stopped -p 127.0.0.1:8080:8080 -e DB_USER -e DB_PASSWORD -e DB_URL -e COOKIE_SECURE spendwise:1`. On a container platform select the repository Dockerfile and route HTTPS traffic to the configured PORT.
5. For a VM, point your domain's DNS to the server and route HTTPS to the bound application port. For example, an installed Caddy service can use `finance.example.com { reverse_proxy 127.0.0.1:8080 }` in its Caddyfile (put the directive on a new line between the braces). Open inbound 80/443 for the proxy.
6. Visit the HTTPS URL from your laptop and phone. Register a practice account and check that a transaction appears on both devices after refresh. Back up the database on the host's schedule. A container restart requires signing in again.

A single instance holds HTTP sessions in memory. Horizontal scaling would require shared sessions or session affinity. The overview loads the full ledger, appropriate for this first personal portfolio app. For larger histories, paginate the transaction endpoint and aggregate chart totals in SQL. For public registration, configure login rate limits at the ingress before opening access broadly.

## Verification and portfolio material

See [the test checklist and troubleshooting guide](docs/TESTING.md) and [portfolio descriptions and interview Q&A](docs/PORTFOLIO.md).


### Dashboard
<img width="1897" height="866" alt="image" src="https://github.com/user-attachments/assets/8ef7f4d8-42b3-46f2-98b3-6a59c44200f7" />

## Application Screenshots
<img width="1896" height="862" alt="Screenshot 2026-12-04 220324" src="https://github.com/user-attachments/assets/37b84df7-38e9-4562-b119-8ca1b17b3a77" />
<img width="1621" height="850" alt="image" src="https://github.com/user-attachments/assets/09600ba0-846b-47ff-b888-4519e00aa083" />
<img width="1917" height="867" alt="image" src="https://github.com/user-attachments/assets/eeb78ddd-13d7-47cd-9d56-8c0cc85894d5" />





