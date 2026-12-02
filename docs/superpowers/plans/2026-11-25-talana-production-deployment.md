# Talana Production Deployment Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deploy the current Talana UI/UX, custom-design draft, gold-tender settlement, host-surface, and self-hosted-font work to the documented Nginx/PHP-FPM production origin without exposing secrets, losing financial data, or disturbing other projects on the server.

**Architecture:** Build the React SPA and ZarAsan static site off-server. Package the Laravel release from an explicit file allowlist because both source worktrees are dirty. Rehearse the one additive migration on MySQL 8, back up and prove restore, deploy backend first, cut over static artifacts second, install only the missing ZarAsan platform vhost, then run dependency-aware health checks and a real-browser smoke matrix.

**Tech Stack:** React 19, TypeScript, Vite 6, Tailwind CSS 4, Laravel 13, PHP 8.4, MySQL 8, Nginx, PHP-FPM, Supervisor, database queue/cache/session drivers.

**Spec:** `docs/host-surface-model-plan.md`, `docs/DEPLOYMENT.md`, `deploy/README.md`, and the user's approval requirement: «پلن دیپلوی رو بده؛ بعد از تأیید من روی سرور دیپلوی کن.»

## Global Constraints

- Do not contact production, migrate a real database, upload artifacts, or change a live process until the user explicitly approves this plan.
- Do not commit or push unless the user separately and explicitly authorizes it.
- Do not use destructive Git operations.
- Do not touch local MySQL on port 3306 or `C:\laragon\data\mysql-8`. Local tests remain on SQLite `:memory:`; a scratch MySQL instance on port 13316 is the only stated exception.
- Never place the origin IP in client assets, build inputs, DNS records, release manifests, screenshots, or commands. Use the existing SSH configuration alias stored in `SSH_TARGET`.
- Never print or copy secret values into logs, chat, manifests, shell history, or command-line arguments. Refer to environment variables by name only.
- Do not change server-wide defaults, PHP alternatives, firewall rules, MySQL defaults, or other projects' Nginx/Supervisor configuration.
- Never run `supervisorctl restart all`. Record process names and PIDs, then restart only confirmed Talana processes.
- Do not delete unfamiliar `.audit`, `.superpowers`, or worktree files. Release archives must exclude them.
- Do not run `migrate:rollback`. The custom-design migration's `down()` deletes custom-design quotations; database rollback means restore from the verified pre-deploy backup.
- Do not run the live tax-proof suite or any tax-authority write without separate explicit authorization.
- Production transactional smoke tests are read-only by default. Custom-design creation and gold-tender settlement run against staging with synthetic accounts unless the user separately authorizes a dedicated production QA write.

---

## Approval Gate

The executor must stop here until all approval inputs are present.

- [ ] User approves this deployment plan.
- [ ] User approves the production maintenance/cutover window.
- [ ] User approves the targeted custom-design migration.
- [ ] `SSH_TARGET` names an existing SSH alias for the production host; no IP literal is used.
- [ ] `BACKUP_DESTINATION` names an approved encrypted off-server backup destination.
- [ ] A staging MySQL 8 database cloned from a production backup is available.
- [ ] Authorized read-only browser accounts are available through the user's secret channel.
- [ ] The user explicitly chooses either staging-only transactional smoke tests or a dedicated production QA write window.

No approval is implied by a prior deployment, a prior SSH session, or approval of the UI/UX work.

---

## Production Readiness Assessment

**Project:** Talana backend  
**Framework:** Laravel 13 (`^13.8`)  
**PHP:** `^8.3`; production target is PHP 8.4  
**Key Packages:** Sanctum 4, PHPUnit 12, Pint; no Horizon/Telescope/Pulse/Larastan dependency is installed  
**Date:** 2026-11-25

### Overall Readiness: NOT READY

**Score: 34/60**

| Dimension | Score | Rating |
|---|---:|---|
| Security | 6 | OK |
| Scalability | 6 | OK |
| Reliability | 6 | OK |
| Hardening | 5 | OK |
| Code Quality | 8 | GOOD |
| Operational Readiness | 3 | CONCERNING |

The score is a release gate, not a claim that the application is unsafe overall. The new financial paths have strong tests and atomic settlement, but the operational evidence required for a safe production release does not yet exist.

### Critical Issues (Must Fix)

#### 1. Validation exceptions can strand an idempotency reservation — Reliability

**Severity:** CRITICAL for retry availability, not for double-spend safety  
**File:** `talana-backend/app/Http/Middleware/EnforceIdempotencyKey.php:25-37`  
**Finding:** `settle()` runs only after `$next()` returns. A validation exception bypasses it, leaving a client-supplied key in progress until expiry. A corrected retry can receive HTTP 409 instead of executing.  
**Why it matters:** The frontend intentionally keeps one key for one logical attempt, including a corrected retry after validation failure.  
**Fix:** Add the failing-first regression and narrowly release the reservation for `ValidationException`; keep other exceptions fail-closed to avoid replaying work that might already have committed.

#### 2. Production migration and rollback evidence is absent — Operational Readiness

**Severity:** CRITICAL  
**File:** `talana-backend/database/migrations/2026_11_25_143902_add_custom_design_fields_to_quotations_table.php`  
**Finding:** The migration changes `contact_id` nullability and adds a constrained `product_id`. Local tests use SQLite, not MySQL 8. Its `down()` deletes every `custom_design` quotation.  
**Why it matters:** MySQL may rebuild or lock the quotations table, and a careless rollback destroys business requests.  
**Fix:** Rehearse on a production-sized MySQL 8 clone, measure lock/runtime behavior, take a verified restorable backup, and keep the schema forward after cutover.

#### 3. Queue and scheduler runbooks contradict provisioned runtime — Operational Readiness

**Severity:** CRITICAL  
**Files:** `deploy/server-bootstrap.sh:380-402`, `deploy/README.md:251-297`  
**Finding:** Bootstrap provisions `talana-queue-worker` on the database queue plus a `talana-schedule` shell loop. The runbook describes Redis/Horizon and `schedule:work`; the installed Composer manifest has no Horizon.  
**Why it matters:** Restarting a nonexistent or wrong program can leave old workers running; enabling both cron and the Supervisor loop can run every scheduled command twice.  
**Fix:** Discover the live process topology, record names/PIDs/configuration, retain exactly one scheduler, and restart only the confirmed Talana worker group.

### Warnings (Should Fix)

#### 4. Config caching disables two AI credential fallbacks — Hardening

**Severity:** WARNING; release blocker if AI template generation is enabled  
**Files:** `talana-backend/app/Agents/InvoiceTemplateAgent.php:187,256`, `talana-backend/config/talana_ai.php:28,39`  
**Finding:** Application code calls `env()` after configuration may be cached.  
**Fix:** Read only from `config('talana_ai.*')` and add a regression that forbids direct `env()` calls under `app/`.

#### 5. ZarAsan SPA origins are missing from CORS — Security

**Severity:** WARNING; release blocker for `app.zaraasan.ir` and `sa.zaraasan.ir`  
**Files:** `talana-backend/config/cors.php:15-22`, `talana-backend/.env.production.example:52`  
**Finding:** Talana and legacy Vercel origins are allowed; ZarAsan origins are not. Bearer-token cross-origin requests still require preflight approval.  
**Fix:** Allow only the exact ZarAsan apex/app/superadmin origins and prove preflights from each SPA host.

#### 6. Production secure-cookie policy is implicit — Hardening

**Severity:** WARNING  
**Files:** `talana-backend/.env.production.example:27-32`, `talana-backend/config/session.php`  
**Finding:** `SESSION_SECURE_COOKIE` is not explicit in the production template. The SPA also creates its bearer-token cookies without the `Secure` attribute in `talana-frontend-hostmodel/src/api.ts:5-16`.  
**Fix:** Set `SESSION_SECURE_COOKIE=true` in production and append `Secure` to SPA auth cookies whenever the page is served over HTTPS.

#### 7. Consumer role and product/request tenant parity are not defined by tests — Security

**Severity:** WARNING; release blocker  
**Files:** `talana-backend/app/Http/Controllers/Api/CustomDesignController.php:16-17`, `talana-backend/app/Services/CustomDesignService.php:17-32`, `talana-backend/app/Http/Controllers/Api/TransactionController.php:89-103`  
**Finding:** `/custom-designs` accepts every `User`, including tenant staff. Product writes select globally and attribute the result to the product tenant without an explicit request/product parity check.  
**Fix:** Keep global marketplace purchases available to tenantless buyers, reject tenant staff from the customer-only custom-design endpoint, and require a tenant-bound purchase context to match the product tenant.

#### 8. Current health endpoints do not prove dependencies — Reliability

**Severity:** WARNING  
**Files:** `deploy/nginx/talana-api.conf:45-50`, `talana-backend/bootstrap/app.php:14-20`  
**Finding:** Nginx `/health` is static and Laravel `/up` proves boot only. Neither proves MySQL, cache, or queue execution.  
**Fix:** Add a local Artisan readiness command that exercises DB, cache, and an asynchronous queue probe, and run it after every backend cutover.

#### 9. Financial write endpoints lack dedicated throttles — Security

**Severity:** WARNING  
**File:** `talana-backend/app/Providers/AppServiceProvider.php:69-117`  
**Finding:** Auth, registration, tax, and serial verification are throttled; transactions and custom designs rely on idempotency but have no endpoint-specific throttle.  
**Fix:** Add a per-owner/IP limiter and apply it to both routes. Keep the limit high enough for legitimate retries and prove a burst receives HTTP 429 without creating rows.

#### 10. No verified off-site backup/restore or deployment automation exists — Operational Readiness

**Severity:** WARNING  
**Files:** `deploy/QUICK-REFERENCE.md:114-129`, `deploy/README.md`  
**Finding:** Only manual dumps are documented; there is no repository-local CI/CD, verified restore drill, retention policy, or release provenance mechanism.  
**Fix:** Use the explicit snapshot, backup, restore, checksum, and rollback gates in this plan. Automation can follow after this controlled release.

### Suggestions (Nice to Have)

- Add CSP/HSTS parity to the SPA/API vhosts after the functional release, without copying the static landing CSP blindly into the React app.
- Add `composer audit`, secret scanning, and static analysis to a future CI pipeline.
- Paginate remaining unbounded list/report queries and add eager-loading review gates.
- Add queue depth, failed-job, scheduler heartbeat, and HTTP 5xx alerting.
- Reconcile deployment documentation with the discovered live topology after release.

### What You Did Well

- Custom designs create unpriced draft quotations with no wallet, transaction, invoice, or ledger movement.
- Gold tender uses the full server-priced invoice, debits full gold weight, and debits only wage/profit/tax in cash.
- Wallet, history, ledger, and invoice changes commit in one database transaction.
- Successful idempotent retries replay one result and do not settle twice.
- The backend suite previously completed with 1172 passing tests and 4890 assertions.
- The frontend has broad hermetic browser coverage, local Vazirmatn fonts, host-aware routing, and mutation locks.
- ZarAsan has a deterministic static build with reference, anchor, DOM-id, and arithmetic audits.

### Recommended Next Steps

1. **Close code/config release blockers** — quick/medium; Tasks 1-4.
2. **Create immutable release snapshots and rerun full verification** — medium; Task 5.
3. **Prove backup restore and MySQL 8 migration on staging** — medium; Tasks 6-7.
4. **Execute the controlled production cutover** — medium; Tasks 8-10.
5. **Run health/browser/financial verification and monitor** — medium; Tasks 11-12.

---

## File Structure

### Backend release changes

- Modify: `talana-backend/app/Agents/InvoiceTemplateAgent.php`
- Modify: `talana-backend/app/Http/Middleware/EnforceIdempotencyKey.php`
- Modify: `talana-backend/app/Services/IdempotencyService.php`
- Modify: `talana-backend/app/Http/Controllers/Api/Store/CheckoutController.php`
- Modify: `talana-backend/app/Http/Controllers/Api/CustomDesignController.php`
- Modify: `talana-backend/app/Services/CustomDesignService.php`
- Modify: `talana-backend/app/Http/Controllers/Api/TransactionController.php`
- Modify: `talana-backend/app/Providers/AppServiceProvider.php`
- Modify: `talana-backend/routes/api.php`
- Modify: `talana-backend/config/cors.php`
- Modify: `talana-backend/.env.production.example`
- Create: `talana-backend/app/Jobs/QueueHealthProbe.php`
- Create: `talana-backend/app/Console/Commands/CheckProductionHealth.php`
- Create/Modify: `talana-backend/tests/Feature/ConsumerCustomDesignTest.php`
- Create/Modify: `talana-backend/tests/Feature/GoldTenderPurchaseTest.php`
- Create/Modify: `talana-backend/tests/Feature/IdempotencyKeyTest.php`
- Create: `talana-backend/tests/Feature/CorsConfigurationTest.php`
- Create: `talana-backend/tests/Feature/ConsumerRateLimitTest.php`
- Modify: `talana-backend/tests/Feature/TestExecutionPipelineTest.php`
- Create: `talana-backend/tests/Feature/ProductionHealthCheckTest.php`

### Frontend release changes

- Modify: `talana-frontend-hostmodel/src/api.ts`
- Create: `talana-frontend-hostmodel/src/lib/cookiePolicy.ts`
- Modify: `talana-frontend-hostmodel/e2e/ui-shell.spec.ts`
- Build output only: `talana-frontend-hostmodel/dist/`

### Deployment-only files

- Create: local release manifest and checksums outside the repository.
- Install only if absent: `deploy-hostmodel/nginx/zaraasan-platform.conf` as `/etc/nginx/sites-available/zaraasan-platform`.
- Do not rewrite unrelated Nginx vhosts or Supervisor programs.

### Interfaces

- `CustomDesignService::create(User $customer, array $data, ?Tenant $requestTenant = null): Quotation`
- `CheckProductionHealth` exposes `php artisan talana:health-check` and exits nonzero if PHP boot, DB, cache, or asynchronous queue execution fails.
- `QueueHealthProbe` stores only a random completion token in cache; it has no financial or tenant side effects.
- Frontend cookie helpers keep local HTTP development working and add `Secure` only on HTTPS.
- Release artifacts expose `SHA256SUMS` and `release-manifest.txt`; production paths remain the existing documented paths.

---

## Task 1: Make AI configuration cache-safe

**Files:**
- Modify: `talana-backend/app/Agents/InvoiceTemplateAgent.php:187,256`
- Modify: `talana-backend/tests/Feature/TestExecutionPipelineTest.php`

- [x] **Step 1: Add the failing regression**

Append this test to `TestExecutionPipelineTest`:

```php
public function test_application_code_reads_environment_only_through_cached_config(): void
{
    $offenders = [];
    $files = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator(app_path(), FilesystemIterator::SKIP_DOTS)
    );

    foreach ($files as $file) {
        if (! $file->isFile() || $file->getExtension() !== 'php') {
            continue;
        }

        if (preg_match('/\benv\s*\(/', (string) file_get_contents($file->getPathname()))) {
            $offenders[] = str_replace(base_path().DIRECTORY_SEPARATOR, '', $file->getPathname());
        }
    }

    sort($offenders);
    $this->assertSame([], $offenders, 'Application code must remain functional when config is cached.');
}
```

Add these imports:

```php
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use FilesystemIterator;
```

- [x] **Step 2: Run it and verify the expected failure**

```bash
export PATH="/c/Users/eh3un/.config/herd/bin/php84:$PATH"
cd /d/talana/talana-backend
php artisan test tests/Feature/TestExecutionPipelineTest.php --filter=test_application_code_reads_environment_only_through_cached_config
```

Expected: FAIL, naming `app/Agents/InvoiceTemplateAgent.php`.

- [x] **Step 3: Replace both direct environment reads**

```php
$apiKey = $this->config['openrouter_api_key'] ?? config('talana_ai.openrouter_api_key');
```

```php
$apiKey = $this->config['openai_api_key'] ?? config('talana_ai.openai_api_key');
```

- [x] **Step 4: Run the regression and agent tests**

```bash
php artisan test tests/Feature/TestExecutionPipelineTest.php tests/Feature/InvoiceTemplateTest.php
```

Expected: all pass.

---

## Task 2: Release validation-failed idempotency keys safely

**Files:**
- Modify: `talana-backend/app/Http/Middleware/EnforceIdempotencyKey.php`
- Modify: `talana-backend/tests/Feature/IdempotencyKeyTest.php`

Laravel renders exceptions before returning control to route middleware. The guard therefore inspects the rendered response rather than catching `ValidationException`: validation responses release their keys, while rendered server exceptions retain them because a mutation may already have committed.

- [x] **Step 1: Add the corrected validation retry regression**

Use a validator exception (`payment_method = invalid`), not an ordinary controller-generated 422:

```php
public function test_a_validation_exception_releases_the_customer_key_for_a_corrected_retry(): void
{
    $buyer = $this->createBuyer();
    $headers = [
        'Authorization' => 'Bearer '.$buyer['token'],
        'Idempotency-Key' => 'corrected-design-retry-0001',
    ];
    $payload = [
        'type' => 'buy_gold',
        'title' => 'خرید طلا',
        'metal' => 'gold',
        'weight_grams' => 0.5,
    ];

    $this->postJson('/api/transactions', array_merge($payload, ['payment_method' => 'invalid']), $headers)
        ->assertStatus(422)
        ->assertJsonValidationErrors('payment_method');

    $this->postJson('/api/transactions', $payload, $headers)
        ->assertStatus(201)
        ->assertHeaderMissing('Idempotent-Replay');

    $this->assertSame(1, $buyer['user']->transactions()->count());
    $this->assertSame(1, WalletTransaction::count());
}
```

- [x] **Step 2: Add the fail-closed server-exception regression**

Add `Illuminate\Support\Facades\Route` and `RuntimeException` imports, then append:

```php
public function test_a_server_exception_keeps_the_key_reserved_to_prevent_a_duplicate_mutation(): void
{
    Route::middleware('idempotent')->post('/api/test-idempotency-exception', function (): never {
        throw new RuntimeException('Simulated failure after a mutation.');
    });

    $headers = ['Idempotency-Key' => 'server-exception-0001'];

    $this->postJson('/api/test-idempotency-exception', [], $headers)->assertStatus(500);

    $this->postJson('/api/test-idempotency-exception', [], $headers)
        ->assertStatus(409)
        ->assertJsonPath('message', 'درخواستی با همین کلید هنوز در حال پردازش است؛ چند لحظه دیگر تلاش کنید.');

    $this->assertDatabaseHas('idempotency_keys', [
        'key' => 'server-exception-0001',
        'status' => IdempotencyKey::STATUS_IN_PROGRESS,
    ]);
}
```

- [x] **Step 3: Verify the red phase**

```bash
php artisan test tests/Feature/IdempotencyKeyTest.php --filter='validation_exception|server_exception'
```

Expected before the fix: the validation retry already passes because settlement releases ordinary non-2xx responses; the server-exception retry incorrectly returns another 500 instead of 409.

- [x] **Step 4: Retain reservations for rendered non-validation exceptions**

Add `Illuminate\Validation\ValidationException` and `Throwable` imports, then replace the settlement block with:

```php
$response = $next($request);

// A rendered server exception may follow a committed mutation, so its key must stay reserved.
if (property_exists($response, 'exception')
    && $response->exception instanceof Throwable
    && ! $response->exception instanceof ValidationException) {
    return $response;
}

$this->idempotency->settle($reservation, $response);

return $this->stamp($request, $reservation, $response);
```

`JsonResponse` carries `ResponseTrait::$exception` even though it does not extend `Illuminate\Http\Response`. Propagated exceptions already remain fail-closed because settlement is never reached.

- [x] **Step 5: Run all idempotency and financial tests**

```bash
php artisan test tests/Feature/IdempotencyKeyTest.php tests/Feature/GoldTenderPurchaseTest.php tests/Feature/ConsumerCustomDesignTest.php tests/Feature/WalletWithdrawalRaceTest.php
```

Expected: all pass; validation retries create exactly one transaction and one ledger row, while server-exception keys remain in progress.

---

## Task 3: Define customer authorization and tenant parity

**Files:**
- Modify: `talana-backend/app/Http/Controllers/Api/CustomDesignController.php`
- Modify: `talana-backend/app/Services/CustomDesignService.php`
- Modify: `talana-backend/app/Http/Controllers/Api/TransactionController.php`
- Modify: `talana-backend/tests/Feature/ConsumerCustomDesignTest.php`
- Modify: `talana-backend/tests/Feature/GoldTenderPurchaseTest.php`

**Decision:** Tenantless `User` accounts are marketplace consumers. Tenant staff and superadmins are not customers for `/custom-designs`. Tenant-bound purchase contexts may buy only products belonging to the active/request tenant; tenantless buyers retain global marketplace access.

- [x] **Step 1: Add failing custom-design authorization and parity tests**

```php
public function test_tenant_staff_cannot_use_the_customer_only_custom_design_endpoint(): void
{
    $admin = $this->createTenantAdmin(\App\Models\Tenant::findOrFail($this->product->tenant_id));

    $this->withAuth($admin['token'])
        ->withTenant($this->product->tenant_id)
        ->postJson('/api/custom-designs', [
            'product_id' => $this->product->id,
            'metal' => 'gold',
            'design_name' => 'طرح',
            'weight_grams' => 2,
        ])
        ->assertStatus(403);

    $this->assertSame(0, Quotation::count());
}

public function test_superadmin_cannot_use_the_customer_only_custom_design_endpoint(): void
{
    $admin = $this->createSuperadmin();

    $this->withAuth($admin['token'])->postJson('/api/custom-designs', [
        'product_id' => $this->product->id,
        'metal' => 'gold',
        'design_name' => 'طرح',
        'weight_grams' => 2,
    ])->assertStatus(403);

    $this->assertSame(0, Quotation::count());
}

public function test_custom_design_service_rejects_a_request_tenant_that_does_not_own_the_product(): void
{
    $buyer = $this->createBuyer();
    $otherTenant = $this->createStoreTenant(['slug' => 'other-custom-design-store']);

    $this->expectException(ValidationException::class);

    app(CustomDesignService::class)->create($buyer['user'], [
        'product_id' => $this->product->id,
        'metal' => 'gold',
        'design_name' => 'طرح',
        'weight_grams' => 2,
    ], $otherTenant);
}
```

Add these imports to `ConsumerCustomDesignTest` if they are not already present:

```php
use App\Services\CustomDesignService;
use Illuminate\Validation\ValidationException;
```

- [x] **Step 2: Add a failing tenant-mismatch purchase test**

Append to `GoldTenderPurchaseTest`:

```php
public function test_a_tenant_bound_purchase_cannot_buy_another_tenants_product(): void
{
    $otherTenant = $this->createStoreTenant(['slug' => 'other-gold-tender-store']);
    $admin = $this->createTenantAdmin($otherTenant);

    $this->withAuth($admin['token'])->withTenant($otherTenant->id)
        ->postJson('/api/transactions', [
            'type' => 'buy_product',
            'title' => 'خرید انگشتر طلا',
            'metal' => 'gold',
            'product_id' => $this->product->id,
            'payment_method' => 'gold',
            'amount_toman' => 2_512_450,
        ])
        ->assertStatus(422)
        ->assertJsonValidationErrors('product_id');

    $this->assertSame(0, Transaction::count());
    $this->assertSame(0, Invoice::count());
    $this->assertSame(0, WalletTransaction::count());
}
```

- [x] **Step 3: Run the red phase**

The authorization, service-parity, and foreign-product purchase tests failed before their guards were added.

```bash
php artisan test tests/Feature/ConsumerCustomDesignTest.php tests/Feature/GoldTenderPurchaseTest.php --filter='tenant_staff|superadmin_cannot|request_tenant|tenant_bound_purchase'
```

Expected: authorization tests fail because staff currently receive 201; the custom-design service accepts a mismatched request tenant; purchase parity fails because the foreign product is accepted.

- [x] **Step 4: Enforce customer-only custom designs**

In `CustomDesignController::store()` replace the current actor guard with:

```php
abort_unless($customer instanceof User, 403, 'این درخواست فقط برای حساب مشتری قابل ثبت است.');
abort_if(
    $customer->tenant_id !== null
        || $customer->tenants()->exists()
        || $customer->isSuperAdmin(),
    403,
    'این درخواست فقط برای حساب مشتری قابل ثبت است.'
);

$requestTenant = $request->attributes->get('tenant');
$quotation = $designs->create(
    $customer,
    $validated,
    $requestTenant instanceof \App\Models\Tenant ? $requestTenant : null
);
```

- [x] **Step 5: Add service-level parity defense**

Change the service signature and insert the parity check before metal validation:

```php
public function create(User $customer, array $data, ?\App\Models\Tenant $requestTenant = null): Quotation
```

```php
$boundTenantId = $requestTenant?->id ?? $customer->tenant_id;

if ($boundTenantId !== null && (int) $boundTenantId !== (int) $product->tenant_id) {
    throw ValidationException::withMessages([
        'product_id' => 'این محصول در فضای کاری فعال شما قابل ثبت نیست.',
    ]);
}
```

- [x] **Step 6: Enforce product purchase parity**

After the product/metal check in `TransactionController::store()` add:

```php
$requestTenant = $request->attributes->get('tenant');
$boundTenantId = $requestTenant instanceof \App\Models\Tenant
    ? $requestTenant->id
    : $user->tenant_id;

if ($product !== null && $boundTenantId !== null && (int) $boundTenantId !== (int) $product->tenant_id) {
    throw ValidationException::withMessages([
        'product_id' => 'این محصول در فضای کاری فعال شما قابل خرید نیست.',
    ]);
}
```

- [x] **Step 7: Run the complete consumer and settlement suites**

```bash
php artisan test tests/Feature/ConsumerCustomDesignTest.php tests/Feature/GoldTenderPurchaseTest.php
```

Expected: all pass, including the existing tenantless-buyer marketplace cases.

---

## Task 4: Close CORS, cookie, throttle, and health gaps

### 4A. CORS

**Files:**
- Modify: `talana-backend/config/cors.php:17-22`
- Modify: `talana-backend/.env.production.example:52`
- Create: `talana-backend/tests/Feature/CorsConfigurationTest.php`

- [x] **Step 1: Create the failing preflight test**

```php
<?php

namespace Tests\Feature;

use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CorsConfigurationTest extends TestCase
{
    #[DataProvider('spaOrigins')]
    public function test_spa_origin_passes_api_preflight(string $origin): void
    {
        $this->withHeaders([
            'Origin' => $origin,
            'Access-Control-Request-Method' => 'POST',
            'Access-Control-Request-Headers' => 'Authorization, Content-Type, Idempotency-Key, X-Tenant',
        ])->options('/api/transactions')
            ->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', $origin);
    }

    public function test_an_unapproved_origin_is_not_reflected(): void
    {
        $this->withHeaders([
            'Origin' => 'https://unapproved.example',
            'Access-Control-Request-Method' => 'POST',
            'Access-Control-Request-Headers' => 'Authorization, Content-Type, Idempotency-Key, X-Tenant',
        ])->options('/api/transactions')
            ->assertNoContent()
            ->assertHeaderMissing('Access-Control-Allow-Origin');
    }

    public static function spaOrigins(): array
    {
        return [
            'Talana landing' => ['https://talaana.ir'],
            'Talana marketplace' => ['https://app.talaana.ir'],
            'ZarAsan landing' => ['https://zaraasan.ir'],
            'ZarAsan app' => ['https://app.zaraasan.ir'],
            'ZarAsan superadmin' => ['https://sa.zaraasan.ir'],
        ];
    }
}
```

- [x] **Step 2: Run it and verify the three ZarAsan cases fail**

```bash
php artisan test tests/Feature/CorsConfigurationTest.php
```

- [x] **Step 3: Add exact ZarAsan patterns**

```php
'#^https://zaraasan\.ir$#',
'#^https://(app|sa)\.zaraasan\.ir$#',
```

Set the production template to:

```env
CORS_ALLOWED_ORIGINS=https://talana-sage.vercel.app,https://talaana.ir,https://app.talaana.ir,https://zaraasan.ir,https://app.zaraasan.ir,https://sa.zaraasan.ir
```

Do not add a wildcard for arbitrary `*.zaraasan.ir`; those hosts redirect to the landing and do not need API access.

- [x] **Step 4: Rerun the preflight test**

Expected: all five origins pass with Laravel's HTTP 204 preflight response and an unapproved origin remains unreflected.

### 4B. Secure cookies

**Files:**
- Modify: `talana-backend/.env.production.example:27-32`
- Modify: `talana-frontend-hostmodel/src/api.ts:5-16`
- Modify: `talana-frontend-hostmodel/e2e/ui-shell.spec.ts`

- [x] **Step 1: Add explicit backend production setting**

```env
SESSION_SECURE_COOKIE=true
```

- [x] **Step 2: Add `Secure` to SPA cookies on HTTPS**

Create `src/lib/cookiePolicy.ts`:

```ts
export interface CookieTarget {
  cookie: string;
}

export function writeCookie(
  target: CookieTarget,
  name: string,
  value: string,
  days: number,
  protocol: string,
): void {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  const secure = protocol === 'https:' ? '; Secure' : '';
  target.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${secure}`;
}

export function clearCookie(target: CookieTarget, name: string, protocol: string): void {
  const secure = protocol === 'https:' ? '; Secure' : '';
  target.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax${secure}`;
}
```

In `src/api.ts`:

```ts
import { clearCookie, writeCookie } from './lib/cookiePolicy';

function setCookie(name: string, value: string, days: number = 30) {
  writeCookie(document, name, value, days, window.location.protocol);
}

function removeCookie(name: string) {
  clearCookie(document, name, window.location.protocol);
}
```

- [x] **Step 3: Add a failing-first cookie-policy regression**

Add these imports and test to `e2e/ui-shell.spec.ts`:

```ts
import { clearCookie, writeCookie } from '../src/lib/cookiePolicy';

test('auth cookie writes add Secure only on HTTPS', () => {
  const writes: string[] = [];
  const target = {
    get cookie() { return ''; },
    set cookie(value: string) { writes.push(value); },
  };

  writeCookie(target, 'talana_token', 'a b', 30, 'https:');
  expect(writes[0]).toMatch(/^talana_token=a%20b; expires=.+; path=\/; SameSite=Lax; Secure$/);

  clearCookie(target, 'talana_token', 'https:');
  expect(writes[1]).toBe('talana_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax; Secure');

  writes.length = 0;
  writeCookie(target, 'talana_token', 'local', 30, 'http:');
  expect(writes[0]).toMatch(/^talana_token=local; expires=.+; path=\/; SameSite=Lax$/);
  expect(writes[0]).not.toContain('Secure');
});
```

Run it before creating the helper to observe the missing-module failure, then run it green after the helper and `api.ts` integration. The production login smoke in Task 11 verifies the browser-visible cookie as the integration check.

### 4C. Financial route throttling

**Files:**
- Modify: `talana-backend/app/Providers/AppServiceProvider.php`
- Modify: `talana-backend/routes/api.php:171-181`
- Create: `talana-backend/tests/Feature/ConsumerRateLimitTest.php`

- [x] **Step 1: Create the failing burst test**

```php
<?php

namespace Tests\Feature;

use App\Models\Quotation;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class ConsumerRateLimitTest extends TestCase
{
    public function test_one_customer_is_limited_to_sixty_custom_design_creations_per_minute(): void
    {
        config(['cache.default' => 'array']);
        Cache::flush();

        $tenant = $this->createMarketplaceTenant(['slug' => 'rate-limit-store']);
        $seller = $this->createSeller($tenant);
        $category = $this->createCategory(['tenant_id' => $tenant->id]);
        $product = $this->createProduct($seller, $category, [
            'title' => 'طراحی سفارشی محدودیت نرخ',
            'metal' => 'gold',
            'is_custom' => true,
            'tenant_id' => $tenant->id,
        ]);
        $buyer = $this->createBuyer();

        for ($attempt = 1; $attempt <= 61; $attempt++) {
            $response = $this->withAuth($buyer['token'])->postJson('/api/custom-designs', [
                'product_id' => $product->id,
                'metal' => 'gold',
                'design_name' => 'طرح '.$attempt,
                'weight_grams' => 2,
            ], [
                'Idempotency-Key' => 'rate-limit-design-'.str_pad((string) $attempt, 4, '0', STR_PAD_LEFT),
            ]);

            if ($attempt <= 60) {
                $response->assertStatus(201);
            } else {
                $response->assertStatus(429)
                    ->assertJsonPath('message', 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی صبر کنید.');
            }
        }

        $this->assertSame(60, Quotation::where('user_id', $buyer['user']->id)->count());
    }
}
```

- [x] **Step 2: Run it and verify request 61 returns 201 instead of 429**

```bash
php artisan test tests/Feature/ConsumerRateLimitTest.php
```

- [x] **Step 3: Register a limiter**

```php
RateLimiter::for('consumer-mutation', function (Request $request): array {
    $owner = $request->user();
    $subject = $owner
        ? $owner::class.':'.$owner->getAuthIdentifier()
        : 'ip:'.hash('sha256', serialize([$request->ip(), $request->route()?->uri()]));

    return [
        Limit::perMinute(60)->by($subject)
            ->response(fn ($request, array $headers) => new JsonResponse(['message' => 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی صبر کنید.'], 429, $headers)),
        Limit::perMinute(120)->by('ip:'.hash('sha256', (string) $request->ip()))
            ->response(fn ($request, array $headers) => new JsonResponse(['message' => 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی صبر کنید.'], 429, $headers)),
    ];
});
```

- [x] **Step 4: Apply it only to the two release routes**

```php
Route::post('/transactions', [TransactionController::class, 'store])
    ->middleware(['idempotent', 'throttle:consumer-mutation']);

Route::post('/custom-designs', [CustomDesignController::class, 'store'])
    ->middleware(['idempotent', 'throttle:consumer-mutation']);
```

- [x] **Step 5: Rerun the burst test**

The test also proves the throttled key is not reserved and succeeds after the isolated cache is reset.

Expected: requests 1-60 return 201, request 61 returns 429, and exactly 60 quotations exist.

### 4D. Dependency-aware health command

**Files:**
- Create: `talana-backend/app/Jobs/QueueHealthProbe.php`
- Create: `talana-backend/app/Console/Commands/CheckProductionHealth.php`
- Create: `talana-backend/tests/Feature/ProductionHealthCheckTest.php`

- [x] **Step 1: Create the queue probe**

```php
<?php

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;

class QueueHealthProbe implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 1;

    public function __construct(public string $token) {}

    public function handle(): void
    {
        Cache::put('queue-health:'.$this->token, 'ok', 60);
    }
}
```

- [x] **Step 2: Create the failing health-command test**

```php
<?php

namespace Tests\Feature;

use App\Jobs\QueueHealthProbe;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class ProductionHealthCheckTest extends TestCase
{
    public function test_health_check_fails_closed_when_the_queue_probe_is_not_processed(): void
    {
        config(['queue.default' => 'database']);
        Queue::fake();

        $this->artisan('talana:health-check')
            ->expectsOutputToContain('FAIL')
            ->assertExitCode(1);

        Queue::assertPushed(QueueHealthProbe::class);
    }
}
```

- [x] **Step 3: Implement the command**

```php
<?php

namespace App\Console\Commands;

use App\Jobs\QueueHealthProbe;
use Illuminate\Console\Command;
use Illuminate\Contracts\Queue\Queue;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue as QueueFacade;
use Illuminate\Support\Str;
use Throwable;

class CheckProductionHealth extends Command
{
    protected $signature = 'talana:health-check';

    protected $description = 'Verify database, cache, and asynchronous queue execution';

    public function handle(): int
    {
        $results = ['php' => true, 'database' => false, 'cache' => false, 'queue' => false];

        try {
            DB::select('select 1');
            $results['database'] = true;
        } catch (Throwable) {
            $results['database'] = false;
        }

        $cacheToken = Str::uuid()->toString();
        $cacheKey = 'health-check:cache:'.$cacheToken;

        try {
            Cache::put($cacheKey, $cacheToken, 60);
            $results['cache'] = Cache::get($cacheKey) === $cacheToken;
        } catch (Throwable) {
            $results['cache'] = false;
        }

        try {
            Cache::forget($cacheKey);
            $results['cache'] = $results['cache'] && Cache::get($cacheKey) === null;
        } catch (Throwable) {
            $results['cache'] = false;
        }

        $connection = config('queue.default');
        $queueToken = Str::uuid()->toString();
        $queueKey = 'queue-health:'.$queueToken;
        $jobId = null;

        if ($connection !== 'sync') {
            try {
                /** @var Queue $queue */
                $queue = QueueFacade::connection($connection);
                $jobId = $queue->push(new QueueHealthProbe($queueToken));
                $deadline = now()->addSeconds(20);

                while (now()->lessThan($deadline)) {
                    if (Cache::get($queueKey) === 'ok') {
                        $results['queue'] = true;
                        break;
                    }

                    usleep(500000);
                }
            } catch (Throwable) {
                $results['queue'] = false;
            }

            try {
                Cache::forget($queueKey);
            } catch (Throwable) {
                $results['cache'] = false;
                $results['queue'] = false;
            }

            if (! $results['queue'] && $jobId !== null) {
                try {
                    QueueFacade::connection($connection)->delete($jobId);
                } catch (Throwable) {
                    $results['queue'] = false;
                }
            }
        }

        $this->table(
            ['Check', 'Status'],
            collect($results)->map(fn (bool $ok, string $name): array => [$name, $ok ? 'OK' : 'FAIL'])->all()
        );

        return in_array(false, $results, true) ? self::FAILURE : self::SUCCESS;
    }
}
```

- [x] **Step 4: Run the health test red, then green**

```bash
php artisan test tests/Feature/ProductionHealthCheckTest.php
```

Expected red: command does not exist. Expected green: command exits 1 under `Queue::fake()` and records the pushed probe.

- [ ] **Step 5: Prove the success path on staging**

Run a real database-queue worker against the staging release, then:

```bash
php artisan talana:health-check
```

Expected: PHP, database, cache, and queue all report OK; exit code 0. Stop the staging worker temporarily and repeat; expected: queue reports FAIL and exit code 1. Restart the worker afterward.

---

## Task 5: Freeze the release and rerun full verification

**Release identity:** Compute one UTC timestamp and reuse it locally and remotely.

```bash
export RELEASE_ID="talana-$(date -u +%Y%m%dT%H%M%SZ)"
export RELEASE_ROOT="/d/talana/.release-$RELEASE_ID"
mkdir -p "$RELEASE_ROOT"
printf '%s\n' "$RELEASE_ID" > "$RELEASE_ROOT/release-id.txt"
```

- [x] **Step 1: Record source provenance**

```bash
git -C /d/talana/talana-backend rev-parse HEAD > "$RELEASE_ROOT/backend-head.txt"
git -C /d/talana/talana-backend status --short > "$RELEASE_ROOT/backend-status.txt"
git -C /d/talana/talana-frontend-hostmodel rev-parse HEAD > "$RELEASE_ROOT/frontend-head.txt"
git -C /d/talana/talana-frontend-hostmodel status --short > "$RELEASE_ROOT/frontend-status.txt"
```

Known starting HEADs are backend `84f8d398280306b648acb20b314c44748c000415` and frontend `03839c98e4628838bb90258d848fd5f2be1eef35`. Any drift after approval requires a new manifest and renewed verification.

- [x] **Step 2: Run backend formatting and the complete suite**

Scoped Pint over the 26 changed/new PHP files passed. The complete backend suite passed with 1198 tests and 5073 assertions; two existing WalletWithdrawalRaceTest warnings remain because their opt-in race fixture is absent. Repository-wide Pint still reports 90 pre-existing, unrelated style issues and was not mass-applied.

```bash
export PATH="/c/Users/eh3un/.config/herd/bin/php84:$PATH"
cd /d/talana/talana-backend
mapfile -t files < <({ git diff --name-only --diff-filter=ACMRTUXB -- '*.php'; git ls-files --others --exclude-standard -- '*.php'; } | sort -u)
vendor/bin/pint --test "${files[@]}"
php artisan test
git diff --check
```

Expected: zero failures. Do not use `--parallel` against local MySQL; the suite must remain on SQLite `:memory:`.

- [x] **Step 3: Run frontend typecheck, production build, and complete hermetic browser suite**

`npm run lint`, `npx tsc --noEmit`, the explicit production-input build, and `npx playwright test --retries=0 --workers=1` passed. Final browser result: 67 tests in 5.0 minutes, including the production service-worker lifecycle and strengthened superadmin host-gate tests.

```bash
cd /d/talana/talana-frontend-hostmodel
npm run lint
VITE_API_URL=https://api.talaana.ir/api \
VITE_APP_NAME=Talana \
VITE_BASE_DOMAIN=talaana.ir \
VITE_PLATFORM_DOMAIN=zaraasan.ir \
npm run build
npx playwright test
```

Expected: zero failures. The known large-chunk warning may remain, but it must be recorded in the manifest.

- [x] **Step 4: Verify built font and host inputs**

Local artifact and browser checks passed: both Vazirmatn WOFF2 files and the license are present, no Google Fonts URL or current/former production origin IP literal appears, and hermetic host-gate coverage proves the local surface contract. Live `app.zaraasan.ir`/`sa.zaraasan.ir` proof remains a Task 11 gate.

- `dist/index.html` references `/fonts/vazirmatn-*.woff2` and contains no Google Fonts URL.
- `dist/fonts/vazirmatn-arabic.woff2`, `dist/fonts/vazirmatn-latin.woff2`, and `dist/fonts/OFL.txt` exist.
- No origin IP literal appears in `dist/`.
- Browser evidence, not string grep alone, proves `app.zaraasan.ir` and `sa.zaraasan.ir` resolve to the intended surfaces.

- [x] **Step 5: Build and audit ZarAsan**

The real build passed with 28 files (786 KB), and `--check-only` also passed; the latter retains a historical undercount because it does not increment its file count in the five root-file copy branches. The packaged output is byte-for-byte identical to the real build. A loopback HTTP browser smoke returned status 200, the correct Persian title/language, both local font families, no horizontal overflow, no broken images, no failed requests, and no page errors.

```bash
cd /d/talana/zarasan-landing
node tools/build.js
node tools/build.js --check-only
```

Expected: exit 0 for both commands.

- [x] **Step 6: Create checksums**

```bash
(
  cd /d/talana/talana-frontend-hostmodel/dist
  find . -type f -print0 | sort -z | xargs -0 sha256sum > "$RELEASE_ROOT/frontend-SHA256SUMS"
)

(
  cd /d/talana/zarasan-landing/dist
  find . -type f -print0 | sort -z | xargs -0 sha256sum > "$RELEASE_ROOT/zarasan-SHA256SUMS"
)
```

Checksum paths are relative to each `dist` directory so verification can run from the extracted candidate directory.

- [x] **Step 7: Package backend from an allowlist**

```bash
set -Eeuo pipefail
git -C /d/talana/talana-backend ls-files -z | while IFS= read -r -d '' file; do
    [ -f "/d/talana/talana-backend/$file" ] || continue
    case "$file" in
        storage/*|.audit/*|.superpowers/*|vendor/*|node_modules/*|.hermes-tmp.*|*/.hermes-tmp.*|auth.json|*.pem|*.key|id_rsa|id_ed25519) continue ;;
        .env|.env.*) [[ "$file" == *.example ]] || continue ;;
    esac
    printf '%s\0' "$file"
done > "$RELEASE_ROOT/backend-files.list"

for file in \
    app/Console/Commands/CheckProductionHealth.php \
    app/Jobs/QueueHealthProbe.php \
    app/Http/Controllers/Api/CustomDesignController.php \
    app/Services/CustomDesignService.php \
    database/migrations/2026_11_25_143902_add_custom_design_fields_to_quotations_table.php \
    tests/Feature/ConsumerCustomDesignTest.php \
    tests/Feature/ConsumerRateLimitTest.php \
    tests/Feature/GoldTenderPurchaseTest.php \
    tests/Feature/CorsConfigurationTest.php \
    tests/Feature/ProductionHealthCheckTest.php
do
    [ -f "/d/talana/talana-backend/$file" ] && printf '%s\0' "$file" >> "$RELEASE_ROOT/backend-files.list"
done

sort -zu "$RELEASE_ROOT/backend-files.list" -o "$RELEASE_ROOT/backend-files.list"
if grep -zEq '(^|/)\.hermes-tmp\.|(^|/)\.audit/|(^|/)\.superpowers/|(^|/)storage/|(^|/)vendor/|(^|/)node_modules/' "$RELEASE_ROOT/backend-files.list"; then
    printf '%s\n' 'forbidden backend archive entry' >&2
    exit 1
fi
tar -C /d/talana/talana-backend --null -T "$RELEASE_ROOT/backend-files.list" -czf "$RELEASE_ROOT/backend-release.tgz"
```

Review the archive listing before upload:

```bash
tar -tzf "$RELEASE_ROOT/backend-release.tgz" > "$RELEASE_ROOT/backend-archive-contents.txt"
if grep -Ev '\.example$' "$RELEASE_ROOT/backend-archive-contents.txt" | grep -Eq '(^|/)\.env($|\.)'; then
    printf '%s\n' 'forbidden backend environment file' >&2
    exit 1
fi
if grep -Eq '(^|/)\.hermes-tmp\.|(^|/)\.audit/|(^|/)\.superpowers/|(^|/)storage/|(^|/)vendor/|(^|/)node_modules/|-----BEGIN .*PRIVATE KEY-----' "$RELEASE_ROOT/backend-archive-contents.txt"; then
    printf '%s\n' 'forbidden backend archive entry' >&2
    exit 1
fi
```

The archive must not contain `.env`, `.env.production`, credentials, `vendor/`, `node_modules/`, local QA artifacts, `.audit/`, `.superpowers/`, or the unrelated deleted report. Runtime `storage/` is excluded entirely; deployment links the release to the existing shared storage directory.

Rehearse extraction and the storage symlink on Linux before upload:

```bash
REHEARSAL=$(mktemp -d)
mkdir -p "$REHEARSAL/release" "$REHEARSAL/shared-storage"
tar -xzf "$RELEASE_ROOT/backend-release.tgz" -C "$REHEARSAL/release"
[ ! -e "$REHEARSAL/release/storage" ] && [ ! -L "$REHEARSAL/release/storage" ]
ln -s "$REHEARSAL/shared-storage" "$REHEARSAL/release/storage"
[ -L "$REHEARSAL/release/storage" ]
[ "$(readlink -f "$REHEARSAL/release/storage")" = "$(readlink -f "$REHEARSAL/shared-storage")" ]
```

- [x] **Step 8: Package static artifacts**

```bash
tar -czf "$RELEASE_ROOT/frontend-dist.tgz" -C /d/talana/talana-frontend-hostmodel/dist .
tar -czf "$RELEASE_ROOT/zarasan-dist.tgz" -C /d/talana/zarasan-landing/dist .
sha256sum "$RELEASE_ROOT"/*.tgz > "$RELEASE_ROOT/artifact-SHA256SUMS"
```

- [x] **Step 9: Write the release manifest**

Record `RELEASE_ID`, both HEADs, dirty-file lists, test commands/results, build inputs by variable name, artifact checksums, migration filename, Nginx baseline expectation, and known warnings. Never record secret values or the origin IP.

### Local execution evidence (2026-11-27)

- `release-manifest.txt` was written and audited against the frozen source lists and artifact hashes; final plan, bootstrap, vhost, harness, evidence, and manifest checksums are recorded in the release provenance ledger. No fresh independent review approval was obtained.
- The selected request tenant now drives product authorization, wallet-ledger attribution, non-product invoice attribution, and idempotency identity; tenantless consumer product purchases still use the product tenant.
- Unexpired pre-deployment idempotency rows still replay or fail closed for their original tenant; cross-tenant legacy keys return 409 without exposing the stored response. Keyless legacy fingerprints remain duplicate refusals, not replays.
- Store checkout explicitly rejects `custom_design` quotations before settlement; the regression previously reached a 500 in `CheckoutService` and now returns 422 with no invoice.
- The throttle/idempotency interaction was tested: a throttled request creates no quotation and leaves its idempotency key available for a later retry. Laravel middleware priority runs `ThrottleRequests` before `EnforceIdempotencyKey` in this runtime.
- Gold-tender invoices explicitly write non-null `commission_amount` and `tax_version = 2`; regressions cover the selected-tenant and raw-gold VAT behavior.
- Task 4D is implemented and unit/feature-tested locally. Real asynchronous-worker success and stopped-worker failure remain unproved until the staging gate.
- The backend allowlist and archive contain 583 files with zero runtime-storage, QA-temp, or forbidden entries; four tracked `.hermes-tmp` sentinel files are explicitly excluded. Windows and native WSL/Linux rehearsals each extracted all 583 files byte-for-byte, proved `storage/` absent, created a real symlink, and verified its resolved target.
- The extracted-REMOTE cutover/rollback harness passes 36 gates with zero failures. Coverage includes atomic-session execution; bootstrap, Supervisor, maintained deployment-asset provenance, static-release, heredoc-syntax, and ERR-inheritance checks; exact inventory, recorded-PID, and `/proc/<pid>/cwd` identity fences; STOPPED/PID-zero verification; late rogue-process detection; PHP-FPM drain timeout and post-reload readiness; journal failure, empty evidence, and SIGKILL refusal; normal cutover and rollback; stopped-queue restoration; partial restart; post-`up` failure; second-signal recovery; and both failed recovery moves. Both move-failure regressions failed before the explicit successful-restore flag was added. Two additional regressions failed before recovery was changed to drain/reload PHP-FPM and wait for a replacement child after restoring the alternate code directory; a string-versus-array index error in the first rollback assertion was corrected and its failing trace re-recorded before the fix. Two recovery-down regressions failed before recovery was changed to continue process fencing and code restoration after a failed recovery `artisan down`, reassert maintenance on early recovery failures, and remain nonzero without reopening traffic. The deployment-asset provenance regression failed against the legacy `/d/talana/deploy` vhost path before the upload was corrected to `/d/talana/deploy-hostmodel`.
- The bootstrap safety gate passes: the generated legacy `deploy.sh` is non-executable and fails closed, and the bootstrap contains no standalone pull, unrestricted migration, wildcard Supervisor restart, or server-side frontend build. `bash -n` passes for the bootstrap and all 19 remote heredocs.
- No production SSH connection, migration, deployment, process restart, commit, or push has occurred. `SSH_TARGET` and `BACKUP_DESTINATION` remain unset, so Tasks 6-12 remain blocked by the Approval Gate.

---

## Task 6: Discover production topology and prove backup restore

All commands in Tasks 6-12 require the completed approval gate.

Set local variables without embedding secrets:

```bash
export SSH_TARGET="existing-production-ssh-alias"
export BACKUP_DESTINATION="approved-encrypted-off-server-destination"
export REMOTE_APP="/home/talana/www/talana-backend"
export REMOTE_FRONTEND="/home/talana/www/talana-frontend"
export REMOTE_ZARASAN="/home/talana/www/zarasan-landing"
```

- [ ] **Step 1: Capture read-only runtime evidence**

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
STATUS="/tmp/talana-supervisor-$RELEASE_ID.txt"
INVENTORY="/tmp/talana-runtime-$RELEASE_ID.tsv"

status_rc=0
supervisorctl status > "$STATUS" 2>&1 || status_rc=$?
printf 'supervisor_status_exit=%s\n' "$status_rc"
awk 'BEGIN { OFS="\t" }
  $1 ~ /^talana-queue-worker($|:)/ || $1 == "talana-schedule" {
    pid=$2 == "RUNNING" ? $4 : ""
    gsub(/,/, "", pid)
    print $1, $2, pid
  }
' "$STATUS" | sort > "$INVENTORY"
[ -s "$INVENTORY" ]
while IFS=$'\t' read -r name state pid; do
  [[ "$name" =~ ^talana-queue-worker:[A-Za-z0-9_.-]+$ || "$name" == talana-schedule ]]
  case "$state" in
    RUNNING)
      [[ "$pid" =~ ^[0-9]+$ ]]
      [ "$pid" -gt 0 ]
      ;;
    STOPPED)
      [ -z "$pid" ] || [ "$pid" = 0 ]
      ;;
    *) exit 1 ;;
  esac
done < "$INVENTORY"
awk -F '\t' '$1 ~ /^talana-queue-worker:/ && $2 == "RUNNING" { found=1 } END { exit !found }' "$INVENTORY"
cat "$INVENTORY"

php -v
php -r 'echo PHP_BINARY, PHP_EOL;'
systemctl is-active php8.4-fpm nginx supervisor
ps -eo pid,ppid,lstart,args | grep -E '[t]alana-(queue|schedule|horizon)|[a]rtisan (queue|schedule|horizon)'
crontab -l 2>/dev/null || true
ls -la /etc/nginx/sites-enabled
cd /etc/nginx/sites-enabled
md5sum * | sort -k2
readlink -f /home/talana/www/talana-backend/storage
readlink -f /home/talana/www/talana-frontend/dist
readlink -f /home/talana/www/zarasan-landing/dist
REMOTE
```

Store the output locally without credentials. The TSV inventory is the only process allowlist used by cutover and rollback: every exact Supervisor name and PID must be reviewed, and any new prefix-matching process or state drift blocks deployment. A nonzero global Supervisor status is expected when any unrelated process is stopped and is not itself a failure. Expected Nginx baseline: `000-catchall` remains the default vhost; do not replace it or rewrite unrelated projects' vhosts, and stop on drift.

- [ ] **Step 2: Resolve scheduler drift and prove graceful-stop headroom**

Confirm that Supervisor can stop an active job without SIGKILL. Inspect only Talana's project configuration; never change server-wide defaults.

```bash
ssh "$SSH_TARGET" 'bash -s' <<'REMOTE'
set -Eeuo pipefail
CONF=/etc/supervisor/conf.d/talana-queue.conf
worker_timeout=$(awk '
  /^\[program:talana-queue-worker\]$/ { section=1; next }
  /^\[/ { section=0 }
  section && /^command=/ {
    if (match($0, /--timeout=[0-9]+/)) {
      print substr($0, RSTART + 10, RLENGTH - 10)
    }
  }
' "$CONF")
worker_stopwait=$(awk '
  /^\[program:talana-queue-worker\]$/ { section=1; next }
  /^\[/ { section=0 }
  section && /^stopwaitsecs=/ { sub(/^stopwaitsecs=/, ""); print; exit }
' "$CONF")
scheduler_stopwait=$(awk '
  /^\[program:talana-schedule\]$/ { section=1; next }
  /^\[/ { section=0 }
  section && /^stopwaitsecs=/ { sub(/^stopwaitsecs=/, ""); print; exit }
' "$CONF")
scheduler_group_stop=$(awk '
  /^\[program:talana-schedule\]$/ { section=1; next }
  /^\[/ { section=0 }
  section && /^stopasgroup=true$/ { print "yes"; exit }
' "$CONF")
scheduler_group_kill=$(awk '
  /^\[program:talana-schedule\]$/ { section=1; next }
  /^\[/ { section=0 }
  section && /^killasgroup=true$/ { print "yes"; exit }
' "$CONF")

printf 'worker_timeout=%s worker_stopwaitsecs=%s\n' "$worker_timeout" "$worker_stopwait"
printf 'scheduler_stopwaitsecs=%s stopasgroup=%s killasgroup=%s\n' "$scheduler_stopwait" "$scheduler_group_stop" "$scheduler_group_kill"
[[ "$worker_timeout" =~ ^[0-9]+$ ]]
[[ "$worker_stopwait" =~ ^[0-9]+$ ]]
[[ "$scheduler_stopwait" =~ ^[0-9]+$ ]]
[ "$worker_stopwait" -gt "$worker_timeout" ]
[ "$scheduler_stopwait" -ge 120 ]
[ "$scheduler_group_stop" = yes ]
[ "$scheduler_group_kill" = yes ]
REMOTE
```

The bootstrap now uses `stopwaitsecs=120` for both programs and group-stop flags for the scheduler. If the live file still has the former 60-second worker wait or lacks scheduler group-stop settings, stop: correct only `/etc/supervisor/conf.d/talana-queue.conf`, apply and verify that exact project configuration under approval, then repeat this gate. Do not continue with a forced-stop window.

- If Supervisor's `talana-schedule` loop is active, no Talana `schedule:run` cron entry may remain.
- If cron is the active scheduler, the duplicate Supervisor loop must be stopped through its exact program name after user approval.
- If Horizon is absent from `composer.json`, do not restart or rely on `talana-horizon`; update the operational note after the release.
- If both Horizon and database workers are active, stop and determine why before proceeding. Only one queue topology may consume the configured production queue.

- [ ] **Step 3: Create a remote backup directory**

```bash
ssh "$SSH_TARGET" 'bash -s' <<'REMOTE'
set -Eeuo pipefail
TS=$(date -u +%Y%m%dT%H%M%SZ)
BACKUP="/home/talana/www/backups/$TS"
mkdir -p "$BACKUP"
chmod 700 "$BACKUP"
printf '%s\n' "$BACKUP" > /tmp/talana-last-backup-path
printf '%s\n' "$TS"
REMOTE
```

- [ ] **Step 4: Back up MySQL without printing credentials**

```bash
ssh "$SSH_TARGET" 'bash -s' <<'REMOTE'
set -Eeuo pipefail
cd /home/talana/www/talana-backend
BACKUP=$(cat /tmp/talana-last-backup-path)
set -a
source .env
set +a
export MYSQL_PWD="$DB_PASSWORD"
mysqldump --single-transaction --quick --routines --triggers --events \
  --default-character-set=utf8mb4 \
  --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USERNAME" \
  "$DB_DATABASE" | gzip > "$BACKUP/mysql.gz"
unset MYSQL_PWD
chmod 600 "$BACKUP/mysql.gz"
gzip -t "$BACKUP/mysql.gz"
sha256sum "$BACKUP/mysql.gz" > "$BACKUP/mysql.gz.sha256"
REMOTE
```

- [ ] **Step 5: Back up code, storage, static releases, and Nginx**

```bash
ssh "$SSH_TARGET" 'bash -s' <<'REMOTE'
set -Eeuo pipefail
BACKUP=$(cat /tmp/talana-last-backup-path)
APP=/home/talana/www/talana-backend

tar -czf "$BACKUP/backend-code.tgz" \
  --exclude="$APP/.env" \
  --exclude="$APP/vendor" \
  --exclude="$APP/storage" \
  --exclude="$APP/bootstrap/cache" \
  -C /home/talana/www talana-backend

tar -hczf "$BACKUP/backend-storage.tgz" \
  -C "$APP" storage

if [ -d "$APP/public/uploads" ]; then
  tar -czf "$BACKUP/backend-public-uploads.tgz" -C "$APP/public" uploads
fi

cp -aL /home/talana/www/talana-frontend/dist "$BACKUP/frontend-dist"
cp -aL /home/talana/www/zarasan-landing/dist "$BACKUP/zarasan-dist"
tar -czf "$BACKUP/nginx.tgz" -C /etc/nginx sites-enabled sites-available
chmod -R go-rwx "$BACKUP"
sha256sum "$BACKUP"/* > "$BACKUP/backup-SHA256SUMS"
REMOTE
```

- [ ] **Step 6: Prove the database backup restores on MySQL 8**

Use a scratch database created for this drill; never restore over production.

```bash
ssh "$SSH_TARGET" 'bash -s' <<'REMOTE'
set -Eeuo pipefail
cd /home/talana/www/talana-backend
BACKUP=$(cat /tmp/talana-last-backup-path)
SCRATCH="talana_restore_$(date -u +%Y%m%d%H%M%S)"
set -a
source .env
set +a
export MYSQL_PWD="$DB_PASSWORD"
mysql --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USERNAME" \
  -e "CREATE DATABASE \`$SCRATCH\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
gzip -dc "$BACKUP/mysql.gz" | mysql --host="$DB_HOST" --port="$DB_PORT" \
  --user="$DB_USERNAME" "$SCRATCH"

for table in migrations tenants users wallets transactions wallet_transactions invoices quotations products jobs failed_jobs; do
  original=$(mysql --batch --skip-column-names --host="$DB_HOST" --port="$DB_PORT" \
    --user="$DB_USERNAME" "$DB_DATABASE" -e "SELECT COUNT(*) FROM \`$table\`;")
  restored=$(mysql --batch --skip-column-names --host="$DB_HOST" --port="$DB_PORT" \
    --user="$DB_USERNAME" "$SCRATCH" -e "SELECT COUNT(*) FROM \`$table\`;")
  printf '%s original=%s restored=%s\n' "$table" "$original" "$restored"
  [ "$original" = "$restored" ]
done

mysql --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USERNAME" \
  -e "DROP DATABASE \`$SCRATCH\`;"
unset MYSQL_PWD
REMOTE
```

Expected: every count matches and the scratch database is removed. A mismatch blocks deployment.

- [ ] **Step 7: Copy the encrypted backup off-server**

Use the approved `BACKUP_DESTINATION` and the user's existing secure transfer mechanism. Verify the remote checksum after transfer. Do not invent a destination or paste credentials into a command.

---

## Task 7: Rehearse the migration on staging MySQL 8

**Migration:** `database/migrations/2026_11_25_143902_add_custom_design_fields_to_quotations_table.php`

- [ ] **Step 1: Restore the production-sized backup into staging**

Use the approved staging MySQL 8 instance. Keep production credentials out of the staging environment.

- [ ] **Step 2: Record the pre-migration state**

```bash
php artisan migrate:status --path=database/migrations/2026_11_25_143902_add_custom_design_fields_to_quotations_table.php
mysql --batch --skip-column-names -e "SELECT COUNT(*) FROM quotations;"
mysql --batch --skip-column-names -e "SELECT COUNT(*) FROM quotations WHERE type='custom_design';"
```

- [ ] **Step 3: Run only the target migration**

```bash
time php artisan migrate --force \
  --path=database/migrations/2026_11_25_143902_add_custom_design_fields_to_quotations_table.php
```

- [ ] **Step 4: Verify schema and backward compatibility**

- `contact_id` is nullable.
- `product_id` exists, is nullable, and has the expected foreign key with `NULL ON DELETE`.
- `design_name`, `design_font`, and `design_details` exist.
- The migration batch contains only the intended migration.
- The previous application release can still read and create ordinary quotations against the migrated schema.
- Existing quotation counts are unchanged.
- No `custom_design` rows are deleted or altered.

- [ ] **Step 5: Rehearse release behavior on staging**

Run the complete custom-design and gold-tender feature suites, then the staging health command with a real worker. Confirm:

- Custom design creates one draft quotation and zero wallet/invoice/ledger rows.
- Admin quote execution rejects custom designs before settlement.
- Gold tender creates one invoice at full value, one combined ledger row, one transaction, full gold debit, and cash-fee debit.
- Failed settlement leaves no partial invoice/history/ledger rows.
- Same-key retry replays one result.
- Validation-failed retry succeeds once with the same key.

- [ ] **Step 6: Record the rehearsal evidence**

Store migration duration, table size, lock wait, server version, schema checks, test output, and health output in the release manifest. If the migration exceeds 30 seconds on a production-sized clone or reports lock wait/timeout, stop and schedule a maintenance window with write traffic paused.

---

## Task 8: Deploy the backend release

- [ ] **Step 1: Upload and verify artifacts**

```bash
scp "$RELEASE_ROOT/backend-release.tgz" "$SSH_TARGET:/tmp/talana-backend-$RELEASE_ID.tgz"
scp "$RELEASE_ROOT/artifact-SHA256SUMS" "$SSH_TARGET:/tmp/talana-artifacts-$RELEASE_ID.sha256"
ssh "$SSH_TARGET" "sha256sum /tmp/talana-backend-$RELEASE_ID.tgz"
```

Compare the printed hash with the local manifest before extraction.

- [ ] **Step 2: Prepare an isolated release directory**

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
APP=/home/talana/www/talana-backend
RELEASE="/home/talana/www/talana-backend.release-$RELEASE_ID"
STORAGE_REAL=$(readlink -f "$APP/storage")

[ ! -e "$RELEASE" ]
mkdir -p "$RELEASE"
tar -xzf "/tmp/talana-backend-$RELEASE_ID.tgz" -C "$RELEASE"
[ ! -e "$RELEASE/storage" ] && [ ! -L "$RELEASE/storage" ]
install -m 600 "$APP/.env" "$RELEASE/.env"
ln -s "$STORAGE_REAL" "$RELEASE/storage"
[ -L "$RELEASE/storage" ]
[ "$(readlink -f "$RELEASE/storage")" = "$STORAGE_REAL" ]
mkdir -p "$RELEASE/bootstrap/cache"
chown -R talana:talana "$RELEASE"
cd "$RELEASE"
composer install --no-dev --optimize-autoloader --no-interaction
php artisan about --only=environment,cache,drivers
REMOTE
```

Pass `RELEASE_ID` as the remote argument. Do not upload `.env` or run Composer from the dirty local tree.

- [ ] **Step 3: Apply approved production configuration by variable name**

In the isolated release's `.env`, verify or set:

```env
APP_ENV=production
APP_DEBUG=false
SESSION_SECURE_COOKIE=true
QUEUE_CONNECTION=database
CACHE_STORE=database
CORS_ALLOWED_ORIGINS=https://talana-sage.vercel.app,https://talaana.ir,https://app.talaana.ir,https://zaraasan.ir,https://app.zaraasan.ir,https://sa.zaraasan.ir
```

Preserve existing `APP_KEY`, database, mail, tax, and AI credentials. Do not print the file. If AI providers are enabled, verify only that `OPENROUTER_API_KEY`/`OPENAI_API_KEY` are present, never their values.

- [ ] **Step 4: Clear stale caches in the isolated release**

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
cd "/home/talana/www/talana-backend.release-$RELEASE_ID"
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan event:clear
php artisan cache:clear
REMOTE
```

`cache:clear` uses the configured database cache and affects shared application cache; run it only inside the approved cutover window.

- [ ] **Step 5: Verify migration status and apply only the target migration**

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
cd "/home/talana/www/talana-backend.release-$RELEASE_ID"
php artisan migrate:status \
  --path=database/migrations/2026_11_25_143902_add_custom_design_fields_to_quotations_table.php

php artisan migrate --force \
  --path=database/migrations/2026_11_25_143902_add_custom_design_fields_to_quotations_table.php
REMOTE
```

If already applied, verify the schema instead of rerunning it. Any error stops the release; do not run `migrate:rollback`.

- [ ] **Step 6: Rebuild caches in the isolated release**

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
cd "/home/talana/www/talana-backend.release-$RELEASE_ID"
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan event:cache
php artisan optimize
REMOTE
```

Expected: every command exits 0. Verify the new route exists:

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
cd "/home/talana/www/talana-backend.release-$RELEASE_ID"
php artisan route:list --path=custom-designs
php artisan route:list --path=transactions
REMOTE
```

- [ ] **Step 7: Execute the atomic backend cutover and restart**

The tenant-aware idempotency hash is incompatible with rows written by the previous release. The service honors unexpired legacy rows for the same tenant, but old and new workers must not accept the same logical request concurrently. Run quiescence, promotion, restart, and final verification in one SSH session so no disconnect can strand maintenance mode between steps. Validate the release and exact Task 6 inventory, enter maintenance mode, stop every recorded process, gracefully reload PHP-FPM, and wait for every old PHP-FPM child to exit before switching directories.

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
APP=/home/talana/www/talana-backend
RELEASE="/home/talana/www/talana-backend.release-$RELEASE_ID"
BACKUP="$APP.bak-$(date -u +%Y%m%dT%H%M%SZ)"
INVENTORY="/tmp/talana-runtime-$RELEASE_ID.tsv"
PRECUTOVER="/tmp/talana-supervisor-precutover-$RELEASE_ID.txt"
AFTER="/tmp/talana-supervisor-after-cutover-$RELEASE_ID.txt"
QUIESCED="/tmp/talana-supervisor-quiesced-$RELEASE_ID.txt"
FINAL="/tmp/talana-supervisor-final-$RELEASE_ID.txt"
RECOVERY="/tmp/talana-supervisor-recovery-$RELEASE_ID.txt"
BACKUP_FILE="/tmp/talana-last-backend-backup-$RELEASE_ID"
SUPERVISOR_LOG="/tmp/talana-supervisor-cutover-$RELEASE_ID.log"

[ -d "$APP" ]
[ ! -e "$BACKUP" ]
[ -f "$RELEASE/artisan" ]
[ -s "$INVENTORY" ]
[ -L "$RELEASE/storage" ]
[ "$(readlink -f "$RELEASE/storage")" = "$(readlink -f "$APP/storage")" ]

while IFS=$'\t' read -r name state pid; do
  [[ "$name" =~ ^talana-queue-worker:[A-Za-z0-9_.-]+$ || "$name" == talana-schedule ]]
  case "$state" in
    RUNNING)
      [[ "$pid" =~ ^[0-9]+$ ]]
      [ "$pid" -gt 0 ]
      ;;
    STOPPED)
      [ -z "$pid" ] || [ "$pid" = 0 ]
      ;;
    *) exit 1 ;;
  esac
done < "$INVENTORY"

cut -f1 "$INVENTORY" | sort > "$INVENTORY.names"
status_rc=0
supervisorctl status > "$PRECUTOVER" 2>&1 || status_rc=$?
printf 'precutover_supervisor_status_exit=%s\n' "$status_rc"
awk '$1 ~ /^talana-queue-worker($|:)/ || $1 == "talana-schedule" {
  pid=$2 == "RUNNING" ? $4 : ""
  gsub(/,/, "", pid)
  print $1 "\t" $2 "\t" pid
}' "$PRECUTOVER" | sort > "$PRECUTOVER.targets"
diff -u "$INVENTORY" "$PRECUTOVER.targets"

mapfile -t workers < <(awk -F '\t' '$1 ~ /^talana-queue-worker:/ && $2 == "RUNNING" { print $1 }' "$INVENTORY")
mapfile -t schedulers < <(awk -F '\t' '$1 == "talana-schedule" && $2 == "RUNNING" { print $1 }' "$INVENTORY")
mapfile -t targets < <(cut -f1 "$INVENTORY")
[ "${#workers[@]}" -gt 0 ]

process_state() {
  supervisorctl status "$1" 2>/dev/null | awk -v name="$1" '$1 == name { print $2; exit }' || true
}

verify_runtime_identity_file() {
  local file="$1"
  local name state pid actual_pid actual_cwd app_cwd
  app_cwd=$(readlink -f "$APP") || return 1
  while IFS=$'\t' read -r name state pid; do
    [ "$state" = RUNNING ] || continue
    actual_pid=$(supervisorctl pid "$name" 2>/dev/null || true)
    [ "$actual_pid" = "$pid" ] || return 1
    actual_cwd=$(readlink -f "/proc/$actual_pid/cwd") || return 1
    [ "$actual_cwd" = "$app_cwd" ] || return 1
  done < "$file"
}

wait_for_stopped() {
  local name="$1"
  local deadline=$((SECONDS + ${STOP_TIMEOUT_SECONDS:-60}))
  local state pid
  while [ "$SECONDS" -lt "$deadline" ]; do
    state=$(process_state "$name")
    pid=$(supervisorctl pid "$name" 2>/dev/null || true)
    if [ "$state" = STOPPED ] && [ "$pid" = 0 ]; then
      return 0
    fi
    sleep 1
  done
  return 1
}

wait_for_running() {
  local name="$1"
  local deadline=$((SECONDS + 30))
  local state pid
  while [ "$SECONDS" -lt "$deadline" ]; do
    state=$(process_state "$name")
    pid=$(supervisorctl pid "$name" 2>/dev/null || true)
    if [ "$state" = RUNNING ] && [[ "$pid" =~ ^[0-9]+$ ]] && [ "$pid" -gt 0 ]; then
      return 0
    fi
    sleep 1
  done
  return 1
}

stop_targets() {
  local name state
  for name in "${targets[@]}"; do
    state=$(process_state "$name")
    if [ "$state" != STOPPED ]; then
      supervisorctl stop "$name" || return 1
    fi
  done
  for name in "${targets[@]}"; do
    wait_for_stopped "$name" || return 1
  done
}

restart_expected() {
  local name
  for name in "${workers[@]}" "${schedulers[@]}"; do
    supervisorctl restart "$name" || return 1
    wait_for_running "$name" || return 1
  done
}

capture_status() {
  local file="$1"
  local label="$2"
  local rc=0
  supervisorctl status > "$file" 2>&1 || rc=$?
  printf '%s_supervisor_status_exit=%s\n' "$label" "$rc"
  awk '$1 ~ /^talana-queue-worker($|:)/ || $1 == "talana-schedule" { print $1 }' "$file" | sort > "$file.targets" || return 1
  diff -u "$INVENTORY.names" "$file.targets" || return 1
}

verify_targets_stopped() {
  local name state pid
  for name in "${targets[@]}"; do
    state=$(process_state "$name")
    pid=$(supervisorctl pid "$name" 2>/dev/null || true)
    [ "$state" = STOPPED ] || return 1
    [ "$pid" = 0 ] || return 1
  done
}

verify_expected_runtime() {
  local file="$1"
  local label="$2"
  local name expected pid actual actual_pid actual_cwd app_cwd
  capture_status "$file" "$label" || return 1
  app_cwd=$(readlink -f "$APP") || return 1
  while IFS=$'\t' read -r name expected pid; do
    actual=$(awk -v name="$name" '$1 == name { print $2; exit }' "$file")
    [ "$actual" = "$expected" ] || return 1
    actual_pid=$(supervisorctl pid "$name" 2>/dev/null || true)
    if [ "$expected" = RUNNING ]; then
      [[ "$actual_pid" =~ ^[0-9]+$ ]] || return 1
      [ "$actual_pid" -gt 0 ] || return 1
      actual_cwd=$(readlink -f "/proc/$actual_pid/cwd") || return 1
      [ "$actual_cwd" = "$app_cwd" ] || return 1
    else
      [ "$actual_pid" = 0 ] || return 1
    fi
  done < "$INVENTORY"
}

drain_old_fpm() {
  local deadline=$((SECONDS + ${DRAIN_TIMEOUT_SECONDS:-120}))
  local pid alive
  while :; do
    alive=0
    for pid in "${old_fpm[@]}"; do
      if kill -0 "$pid" 2>/dev/null; then
        alive=1
      fi
    done
    [ "$alive" -eq 0 ] && return 0
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep 1
  done
}

drain_fpm() {
  local children
  FPM_MASTER=$(systemctl show -p MainPID --value php8.4-fpm) || return 1
  [[ "$FPM_MASTER" =~ ^[0-9]+$ ]] || return 1
  [ "$FPM_MASTER" -gt 1 ] || return 1
  children=$(pgrep -P "$FPM_MASTER" | sort -n) || return 1
  [ -n "$children" ] || return 1
  mapfile -t old_fpm <<< "$children"
  systemctl is-active --quiet php8.4-fpm || return 1
  systemctl reload php8.4-fpm || return 1
  drain_old_fpm || return 1
}

wait_for_fpm_ready() {
  local deadline=$((SECONDS + ${FPM_READY_TIMEOUT_SECONDS:-30}))
  local children
  while :; do
    systemctl is-active --quiet php8.4-fpm || return 1
    children=$(pgrep -P "$FPM_MASTER" 2>/dev/null || true)
    [ -n "$children" ] && return 0
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep 1
  done
}

reassert_maintenance() {
  [ -d "$APP" ] || return 0
  (cd "$APP" && php artisan down --retry=60) || true
}

recover_old_runtime() {
  local rc=0
  local safe_app=0
  local restored=0
  local failed="$APP.failed-$(date -u +%Y%m%dT%H%M%SZ)-$$"
  trap - ERR
  trap '' INT TERM HUP
  set +e
  printf '%s\n' 'cutover failed; stopping all recorded processes and restoring the old runtime' >&2
  if [ -d "$APP" ]; then
    (cd "$APP" && php artisan down --retry=60) || rc=1
  fi
  if ! stop_targets || ! drain_fpm; then
    reassert_maintenance
    return 1
  fi
  if [ -d "$BACKUP" ]; then
    if [ -d "$APP" ]; then
      if mv "$APP" "$failed"; then
        if mv "$BACKUP" "$APP"; then
          restored=1
        else
          rc=1
        fi
      else
        rc=1
      fi
    elif [ ! -e "$APP" ]; then
      if mv "$BACKUP" "$APP"; then
        restored=1
      else
        rc=1
      fi
    else
      rc=1
    fi
    [ "$restored" -eq 1 ] && safe_app=1
  elif [ -d "$APP" ]; then
    safe_app=1
  else
    rc=1
  fi
  if [ "$restored" -eq 1 ]; then
    if ! drain_fpm || ! wait_for_fpm_ready; then
      reassert_maintenance
      return 1
    fi
  fi
  if [ "$safe_app" -eq 1 ]; then
    if ! restart_expected || ! verify_expected_runtime "$RECOVERY" recovery; then
      reassert_maintenance
      return 1
    fi
    (cd "$APP" && php artisan up) || rc=1
    systemctl is-active --quiet php8.4-fpm nginx supervisor || rc=1
    if [ "$rc" -ne 0 ]; then
      (cd "$APP" && php artisan down --retry=60) || true
    fi
  fi
  if [ "$rc" -ne 0 ]; then
    printf '%s\n' 'old-runtime recovery did not satisfy every verification gate' >&2
  fi
  return "$rc"
}

handle_error() {
  local rc="$1"
  trap - ERR
  trap '' INT TERM HUP
  printf 'cutover aborted with exit %s\n' "$rc" >&2
  recover_old_runtime || true
  exit "$rc"
}

cd "$APP"
CUTOVER_STARTED=$(date -u +%Y-%m-%dT%H:%M:%SZ)
trap 'handle_error $?' ERR
trap 'handle_error 130' INT
trap 'handle_error 143' TERM
trap 'handle_error 129' HUP
php artisan down --retry=60
verify_runtime_identity_file "$PRECUTOVER.targets"
stop_targets

if ! journalctl -u supervisor --since "$CUTOVER_STARTED" --no-pager -o cat > "$SUPERVISOR_LOG"; then
  printf '%s\n' 'Supervisor journal capture failed; refusing cutover' >&2
  false
fi
[ -s "$SUPERVISOR_LOG" ]
target_pattern=$(printf '%s\n' "${targets[@]}" | paste -sd '|' -)
if grep -E "($target_pattern).*(killed|SIGKILL)|(killed|SIGKILL).*($target_pattern)" "$SUPERVISOR_LOG"; then
  printf '%s\n' 'a recorded Talana process was force-killed; refusing cutover' >&2
  false
fi

drain_fpm
capture_status "$QUIESCED" quiesced
verify_targets_stopped
mv "$APP" "$BACKUP"
mv "$RELEASE" "$APP"
printf '%s\n' "$BACKUP" > "$BACKUP_FILE"

capture_status "$AFTER" after_cutover
verify_targets_stopped

cd "$APP"
php artisan queue:restart
systemctl reload php8.4-fpm
wait_for_fpm_ready
restart_expected
php artisan up
systemctl is-active --quiet php8.4-fpm nginx supervisor
verify_expected_runtime "$FINAL" final
trap - ERR INT TERM HUP
REMOTE
```

The release's `storage` symlink keeps uploads, logs, and the maintenance marker continuous. Global Supervisor status is captured non-fatally because stopped or unrelated processes make it return nonzero. The script accepts only stable RUNNING/STOPPED inventory states, stops every exact recorded target, waits for STOPPED with PID zero, requires successful nonempty Supervisor journal evidence, and drains old PHP-FPM children before promotion. Any ERR, INT, TERM, or HUP stops all recorded processes, drains PHP-FPM, restores the prior directory, drains/reloads PHP-FPM again after that restore, waits for a replacement child, restarts only processes recorded as RUNNING, and verifies their final states before reopening; recovery failures remain nonzero. Never use `restart all`.

- [ ] **Step 8: Audit the atomic cutover evidence**

Confirm the remote pre-cutover, post-cutover, final, and any recovery status files contain only the exact inventory names. Confirm the backup pointer names the retained old release, the Supervisor journal contains no forced termination for a recorded process, and the final PHP-FPM/Nginx/Supervisor checks passed. Do not continue to static cutover if any recovery message or state mismatch is present.

- [ ] **Step 9: Run dependency-aware health checks**

```bash
ssh "$SSH_TARGET" 'cd /home/talana/www/talana-backend && php artisan talana:health-check'
curl -fsS https://api.talaana.ir/up
curl -fsS https://api.talaana.ir/api/products > /dev/null
```

Expected: health command reports PHP/database/cache/queue OK and exits 0; `/up` and the public catalog return 2xx. Nginx `/health` remains an edge liveness check only.

---

## Task 9: Cut over the React SPA

The same SPA artifact serves Talana, tenant hosts, `app.zaraasan.ir`, and `sa.zaraasan.ir` through their respective exact Nginx server names.

- [ ] **Step 1: Upload and verify the SPA artifact**

```bash
scp "$RELEASE_ROOT/frontend-dist.tgz" "$SSH_TARGET:/tmp/talana-frontend-$RELEASE_ID.tgz"
scp "$RELEASE_ROOT/frontend-SHA256SUMS" "$SSH_TARGET:/tmp/talana-frontend-$RELEASE_ID-SHA256SUMS"
ssh "$SSH_TARGET" "sha256sum /tmp/talana-frontend-$RELEASE_ID.tgz"
```

- [ ] **Step 2: Extract a timestamped release and verify checksums**

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
FRONTEND=/home/talana/www/talana-frontend
CANDIDATE="$FRONTEND/dist-release-$RELEASE_ID"
BACKUP="$FRONTEND/dist.bak-$RELEASE_ID"

trap 'exit 143' TERM
trap 'exit 129' HUP
[ ! -e "$CANDIDATE" ]
[ ! -e "$BACKUP" ]
mkdir -p "$CANDIDATE"
tar -xzf "/tmp/talana-frontend-$RELEASE_ID.tgz" -C "$CANDIDATE"
cd "$CANDIDATE"
sha256sum -c /tmp/talana-frontend-$RELEASE_ID-SHA256SUMS
cp -aL "$FRONTEND/dist" "$BACKUP"
printf '%s\n' "$BACKUP" > "/tmp/talana-last-frontend-backup-$RELEASE_ID"
REMOTE
```

Upload the checksum file separately before running `sha256sum -c`. Paths inside that file must be relative to `dist`.

- [ ] **Step 3: Copy new files except `index.html`, then swap the entry point last**

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
FRONTEND=/home/talana/www/talana-frontend
CANDIDATE="$FRONTEND/dist-release-$RELEASE_ID"

trap 'exit 143' TERM
trap 'exit 129' HUP
find "$CANDIDATE" -mindepth 1 -maxdepth 1 ! -name index.html \
  -exec cp -a {} "$FRONTEND/dist/" \;
install -m 644 "$CANDIDATE/index.html" "$FRONTEND/dist/index.html.tmp"
mv -f "$FRONTEND/dist/index.html.tmp" "$FRONTEND/dist/index.html"
REMOTE
```

This includes `sw.js`, local fonts, manifests, and all hashed assets. Old hashed assets remain intentionally so edge-cached HTML from the previous release still resolves.

- [ ] **Step 4: Verify live headers**

```bash
curl -fsSI https://app.talaana.ir/ | grep -iE 'HTTP/|cache-control|content-type|x-content-type-options'
curl -fsSI https://app.talaana.ir/sw.js | grep -iE 'HTTP/|cache-control'
curl -fsSI https://app.talaana.ir/fonts/vazirmatn-arabic.woff2 | grep -iE 'HTTP/|cache-control|content-type'
```

Expected: entry point and service worker are `no-store`; font returns 200 with a font content type.

---

## Task 10: Cut over ZarAsan and install the exact platform vhost if missing

- [ ] **Step 1: Upload, verify, and back up the static release**

```bash
scp "$RELEASE_ROOT/zarasan-dist.tgz" "$SSH_TARGET:/tmp/talana-zarasan-$RELEASE_ID.tgz"
scp "$RELEASE_ROOT/zarasan-SHA256SUMS" "$SSH_TARGET:/tmp/talana-zarasan-$RELEASE_ID-SHA256SUMS"
ssh "$SSH_TARGET" "sha256sum /tmp/talana-zarasan-$RELEASE_ID.tgz"
```

- [ ] **Step 2: Replace the static directory from the verified candidate**

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
ROOT=/home/talana/www/zarasan-landing
CANDIDATE="$ROOT/dist-release-$RELEASE_ID"
BACKUP="$ROOT/dist.bak-$RELEASE_ID"

trap 'exit 143' TERM
trap 'exit 129' HUP
[ ! -e "$CANDIDATE" ]
[ ! -e "$BACKUP" ]
mkdir -p "$CANDIDATE"
tar -xzf "/tmp/talana-zarasan-$RELEASE_ID.tgz" -C "$CANDIDATE"
cd "$CANDIDATE"
sha256sum -c /tmp/talana-zarasan-$RELEASE_ID-SHA256SUMS
cp -aL "$ROOT/dist" "$BACKUP"
printf '%s\n' "$BACKUP" > "/tmp/talana-last-zarasan-backup-$RELEASE_ID"
find "$CANDIDATE" -mindepth 1 -maxdepth 1 ! -name index.html \
  -exec cp -a {} "$ROOT/dist/" \;
install -m 644 "$CANDIDATE/index.html" "$ROOT/dist/index.html.tmp"
mv -f "$ROOT/dist/index.html.tmp" "$ROOT/dist/index.html"
REMOTE
```

- [ ] **Step 3: Install `zaraasan-platform` only when absent**

```bash
scp /d/talana/deploy-hostmodel/nginx/zaraasan-platform.conf "$SSH_TARGET:/tmp/zaraasan-platform.conf"
ssh "$SSH_TARGET" 'bash -s' <<'REMOTE'
set -Eeuo pipefail
TARGET=/etc/nginx/sites-available/zaraasan-platform
LINK=/etc/nginx/sites-enabled/zaraasan-platform
target_created=0
link_created=0

if [ -e "$TARGET" ] || [ -L "$LINK" ]; then
  echo 'zaraasan-platform already exists; compare it with the approved release and stop on drift.'
  exit 42
fi

rollback_new_vhost() {
  status=$?
  trap - EXIT INT TERM HUP
  if [ "$status" -ne 0 ]; then
    if [ "$link_created" -eq 1 ]; then
      rm -f "$LINK"
    fi
    if [ "$target_created" -eq 1 ]; then
      rm -f "$TARGET"
    fi
  fi
  exit "$status"
}
trap rollback_new_vhost EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

install -m 644 /tmp/zaraasan-platform.conf "$TARGET"
target_created=1
ln -s ../sites-available/zaraasan-platform "$LINK"
link_created=1
nginx -t
systemctl reload nginx
trap - EXIT INT TERM HUP
REMOTE
```

If the vhost already exists, compare its checksum with the approved file. Do not overwrite it automatically. Stop on drift.

- [ ] **Step 4: Prove the exact vhost answered**

```bash
curl -sS -o /dev/null -w '%{http_code}\n' https://app.zaraasan.ir/
curl -sS -o /dev/null -w '%{http_code}\n' https://sa.zaraasan.ir/
ssh "$SSH_TARGET" "tail -20 /var/log/nginx/zaraasan-platform-access.log"
```

Expected: 200 plus log lines containing `host=app.zaraasan.ir sni=app.zaraasan.ir` and `host=sa.zaraasan.ir sni=sa.zaraasan.ir`. A 301 to the ZarAsan apex means the exact vhost is not preferred; stop.

- [ ] **Step 5: Verify static landing behavior**

```bash
curl -fsS https://zaraasan.ir/ > /dev/null
curl -sS -o /dev/null -w '%{http_code}\n' https://zaraasan.ir/this-path-must-not-exist
curl -sS -o /dev/null -w '%{http_code}\n' https://junk.zaraasan.ir/
```

Expected: landing 200, unknown ZarAsan path 404, junk subdomain redirects to the apex.

---

## Task 11: Run the live browser and financial smoke matrix

Use the real browser against production URLs with synthetic/read-only API routes only for UI states that would otherwise write. Do not intercept a request and then claim the real production endpoint was verified.

### Host and UI matrix

| Surface | Required evidence |
|---|---|
| `https://talaana.ir/` | Talana landing renders; no ZarAsan branding; no console/page errors |
| `https://app.talaana.ir/` | Marketplace app renders; local Vazirmatn loads; catalog API succeeds |
| Existing tenant host | Tenant app renders; tenant identity remains correct; no superadmin chrome |
| `https://zaraasan.ir/` | ZarAsan static landing renders; calculator arithmetic matches; unknown path remains 404 |
| `https://app.zaraasan.ir/` | Platform tenant-entry/login surface; no superadmin dashboard |
| `https://sa.zaraasan.ir/#/login` | Login renders; non-superadmin is denied after authentication |
| `https://sa.zaraasan.ir/#/superadmin/dashboard` | Authorized superadmin sees platform chrome; production tenant host redirects superadmin hash |
| Talana/ZarAsan login | Real API login succeeds; bearer token cookie is `Secure` on HTTPS |
| Marketplace custom design | UI uses real product ID, metal parity, stable retry key, and draft endpoint |
| Zargar custom design | Same draft contract; no paid `buy_product` request |
| Product purchase | Cash and gold-tender UI show correct fee/invoice distinction |
| Mobile viewport | No horizontal overflow; dialogs fit; navigation lock works during pending mutation |
| Keyboard | Focus trap, Escape policy, focus restoration, and visible focus rings work |

- [ ] **Step 1: Capture screenshots and browser diagnostics**

Save screenshots and console/network/request-failure logs under a local production evidence directory named with `RELEASE_ID`. Exclude credentials and origin IPs.

- [ ] **Step 2: Run read-only production checks**

Verify catalog, login, panel navigation, host gates, local fonts, and CORS response headers. No production database writes are required for this pass.

- [ ] **Step 3: Run transactional smoke tests on staging**

Use synthetic users/products and assert:

- Custom design: one draft, zero transaction/invoice/ledger rows.
- Gold tender: full invoice value, full gold debit, cash fee only, one combined ledger row.
- Insufficient gold/cash: no partial rows.
- Same-key retry: one settlement and `Idempotent-Replay: true`.
- Validation failure then corrected same-key retry: exactly one successful result.
- Tenant mismatch and tenant-staff custom design: rejected before writes.

- [ ] **Step 4: Run production write smoke only if separately approved**

If the user authorizes a dedicated production QA account/tenant, use one reversible draft custom-design request and one small gold-tender purchase. Record IDs, before/after balances, invoice/ledger IDs, and cleanup/reversal procedure. Never use a real customer's wallet.

---

## Task 12: Rollback, monitoring, and handoff

### Rollback triggers

Stop and roll back if any of the following occurs:

- Migration fails, exceeds the rehearsed bound, or leaves uncertain schema state.
- `talana:health-check` exits nonzero after cutover.
- PHP/API returns sustained 5xx or login/preflight fails on a required SPA host.
- Wrong host surface or superadmin exposure appears.
- Custom design moves money or creates an invoice.
- Gold tender produces a partial ledger/history/invoice or incorrect full-invoice/cash-fee values.
- Queue/scheduler duplication is detected.
- Any unrelated project's vhost or Supervisor process changes.

### Backend code rollback — schema stays forward

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
APP=/home/talana/www/talana-backend
INVENTORY="/tmp/talana-runtime-$RELEASE_ID.tsv"
BACKUP_FILE="/tmp/talana-last-backend-backup-$RELEASE_ID"
STATUS="/tmp/talana-supervisor-rollback-$RELEASE_ID.txt"
QUIESCED="/tmp/talana-supervisor-rollback-quiesced-$RELEASE_ID.txt"
FINAL="/tmp/talana-supervisor-rollback-final-$RELEASE_ID.txt"
RECOVERY="/tmp/talana-supervisor-rollback-recovery-$RELEASE_ID.txt"
FAILED="$APP.failed-$(date -u +%Y%m%dT%H%M%SZ)"

[ ! -e "$FAILED" ]
[ -d "$APP" ]
[ -s "$INVENTORY" ]
[ -f "$BACKUP_FILE" ]
BACKUP=$(cat "$BACKUP_FILE")
case "$BACKUP" in "$APP".bak-*) ;; *) exit 1 ;; esac
[ -d "$BACKUP" ]

while IFS=$'\t' read -r name state pid; do
  [[ "$name" =~ ^talana-queue-worker:[A-Za-z0-9_.-]+$ || "$name" == talana-schedule ]]
  case "$state" in
    RUNNING)
      [[ "$pid" =~ ^[0-9]+$ ]]
      [ "$pid" -gt 0 ]
      ;;
    STOPPED)
      [ -z "$pid" ] || [ "$pid" = 0 ]
      ;;
    *) exit 1 ;;
  esac
done < "$INVENTORY"

cut -f1 "$INVENTORY" | sort > "$INVENTORY.names"
mapfile -t workers < <(awk -F '\t' '$1 ~ /^talana-queue-worker:/ && $2 == "RUNNING" { print $1 }' "$INVENTORY")
mapfile -t schedulers < <(awk -F '\t' '$1 == "talana-schedule" && $2 == "RUNNING" { print $1 }' "$INVENTORY")
mapfile -t targets < <(cut -f1 "$INVENTORY")
[ "${#workers[@]}" -gt 0 ]

status_rc=0
supervisorctl status > "$STATUS" 2>&1 || status_rc=$?
printf 'rollback_supervisor_status_exit=%s\n' "$status_rc"
awk '$1 ~ /^talana-queue-worker($|:)/ || $1 == "talana-schedule" {
  pid=$2 == "RUNNING" ? $4 : ""
  gsub(/,/, "", pid)
  print $1 "\t" $2 "\t" pid
}' "$STATUS" | sort > "$STATUS.tsv"
cut -f1 "$STATUS.tsv" > "$STATUS.targets"
diff -u "$INVENTORY.names" "$STATUS.targets"

process_state() {
  supervisorctl status "$1" 2>/dev/null | awk -v name="$1" '$1 == name { print $2; exit }' || true
}

verify_runtime_identity_file() {
  local file="$1"
  local name state pid actual_pid actual_cwd app_cwd
  app_cwd=$(readlink -f "$APP") || return 1
  while IFS=$'\t' read -r name state pid; do
    [ "$state" = RUNNING ] || continue
    actual_pid=$(supervisorctl pid "$name" 2>/dev/null || true)
    [ "$actual_pid" = "$pid" ] || return 1
    actual_cwd=$(readlink -f "/proc/$actual_pid/cwd") || return 1
    [ "$actual_cwd" = "$app_cwd" ] || return 1
  done < "$file"
}

wait_for_stopped() {
  local name="$1"
  local deadline=$((SECONDS + ${STOP_TIMEOUT_SECONDS:-60}))
  local state pid
  while [ "$SECONDS" -lt "$deadline" ]; do
    state=$(process_state "$name")
    pid=$(supervisorctl pid "$name" 2>/dev/null || true)
    if [ "$state" = STOPPED ] && [ "$pid" = 0 ]; then
      return 0
    fi
    sleep 1
  done
  return 1
}

wait_for_running() {
  local name="$1"
  local deadline=$((SECONDS + 30))
  local state pid
  while [ "$SECONDS" -lt "$deadline" ]; do
    state=$(process_state "$name")
    pid=$(supervisorctl pid "$name" 2>/dev/null || true)
    if [ "$state" = RUNNING ] && [[ "$pid" =~ ^[0-9]+$ ]] && [ "$pid" -gt 0 ]; then
      return 0
    fi
    sleep 1
  done
  return 1
}

stop_targets() {
  local name state
  for name in "${targets[@]}"; do
    state=$(process_state "$name")
    if [ "$state" != STOPPED ]; then
      supervisorctl stop "$name" || return 1
    fi
  done
  for name in "${targets[@]}"; do
    wait_for_stopped "$name" || return 1
  done
}

restart_expected() {
  local name
  for name in "${workers[@]}" "${schedulers[@]}"; do
    supervisorctl restart "$name" || return 1
    wait_for_running "$name" || return 1
  done
}

capture_status() {
  local file="$1"
  local label="$2"
  local rc=0
  supervisorctl status > "$file" 2>&1 || rc=$?
  printf '%s_supervisor_status_exit=%s\n' "$label" "$rc"
  awk '$1 ~ /^talana-queue-worker($|:)/ || $1 == "talana-schedule" { print $1 }' "$file" | sort > "$file.targets" || return 1
  diff -u "$INVENTORY.names" "$file.targets" || return 1
}

verify_targets_stopped() {
  local name state pid
  for name in "${targets[@]}"; do
    state=$(process_state "$name")
    pid=$(supervisorctl pid "$name" 2>/dev/null || true)
    [ "$state" = STOPPED ] || return 1
    [ "$pid" = 0 ] || return 1
  done
}

verify_expected_runtime() {
  local file="$1"
  local label="$2"
  local name expected pid actual actual_pid actual_cwd app_cwd
  capture_status "$file" "$label" || return 1
  app_cwd=$(readlink -f "$APP") || return 1
  while IFS=$'\t' read -r name expected pid; do
    actual=$(awk -v name="$name" '$1 == name { print $2; exit }' "$file")
    [ "$actual" = "$expected" ] || return 1
    actual_pid=$(supervisorctl pid "$name" 2>/dev/null || true)
    if [ "$expected" = RUNNING ]; then
      [[ "$actual_pid" =~ ^[0-9]+$ ]] || return 1
      [ "$actual_pid" -gt 0 ] || return 1
      actual_cwd=$(readlink -f "/proc/$actual_pid/cwd") || return 1
      [ "$actual_cwd" = "$app_cwd" ] || return 1
    else
      [ "$actual_pid" = 0 ] || return 1
    fi
  done < "$INVENTORY"
}

drain_old_fpm() {
  local deadline=$((SECONDS + ${DRAIN_TIMEOUT_SECONDS:-120}))
  local pid alive
  while :; do
    alive=0
    for pid in "${old_fpm[@]}"; do
      if kill -0 "$pid" 2>/dev/null; then
        alive=1
      fi
    done
    [ "$alive" -eq 0 ] && return 0
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep 1
  done
}

drain_fpm() {
  local children
  FPM_MASTER=$(systemctl show -p MainPID --value php8.4-fpm) || return 1
  [[ "$FPM_MASTER" =~ ^[0-9]+$ ]] || return 1
  [ "$FPM_MASTER" -gt 1 ] || return 1
  children=$(pgrep -P "$FPM_MASTER" | sort -n) || return 1
  [ -n "$children" ] || return 1
  mapfile -t old_fpm <<< "$children"
  systemctl is-active --quiet php8.4-fpm || return 1
  systemctl reload php8.4-fpm || return 1
  drain_old_fpm || return 1
}

wait_for_fpm_ready() {
  local deadline=$((SECONDS + ${FPM_READY_TIMEOUT_SECONDS:-30}))
  local children
  while :; do
    systemctl is-active --quiet php8.4-fpm || return 1
    children=$(pgrep -P "$FPM_MASTER" 2>/dev/null || true)
    [ -n "$children" ] && return 0
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep 1
  done
}

reassert_maintenance() {
  [ -d "$APP" ] || return 0
  (cd "$APP" && php artisan down --retry=60) || true
}

recover_new_runtime() {
  local rc=0
  local safe_app=0
  local restored=0
  local failed="$APP.rollback-failed-$(date -u +%Y%m%dT%H%M%SZ)-$$"
  trap - ERR
  trap '' INT TERM HUP
  set +e
  printf '%s\n' 'rollback failed; stopping all recorded processes and restoring the new runtime' >&2
  if [ -d "$APP" ]; then
    (cd "$APP" && php artisan down --retry=60) || rc=1
  fi
  if ! stop_targets || ! drain_fpm; then
    reassert_maintenance
    return 1
  fi
  if [ -d "$FAILED" ]; then
    if [ -d "$APP" ]; then
      if mv "$APP" "$failed"; then
        if mv "$FAILED" "$APP"; then
          restored=1
        else
          rc=1
        fi
      else
        rc=1
      fi
    elif [ ! -e "$APP" ]; then
      if mv "$FAILED" "$APP"; then
        restored=1
      else
        rc=1
      fi
    else
      rc=1
    fi
    [ "$restored" -eq 1 ] && safe_app=1
  elif [ -d "$APP" ]; then
    safe_app=1
  else
    rc=1
  fi
  if [ "$restored" -eq 1 ]; then
    if ! drain_fpm || ! wait_for_fpm_ready; then
      reassert_maintenance
      return 1
    fi
  fi
  if [ "$safe_app" -eq 1 ]; then
    if ! restart_expected || ! verify_expected_runtime "$RECOVERY" rollback_recovery; then
      reassert_maintenance
      return 1
    fi
    (cd "$APP" && php artisan up) || rc=1
    systemctl is-active --quiet php8.4-fpm nginx supervisor || rc=1
    if [ "$rc" -ne 0 ]; then
      (cd "$APP" && php artisan down --retry=60) || true
    fi
  fi
  if [ "$rc" -ne 0 ]; then
    printf '%s\n' 'new-runtime recovery did not satisfy every verification gate' >&2
  fi
  return "$rc"
}

handle_error() {
  local rc="$1"
  trap - ERR
  trap '' INT TERM HUP
  printf 'rollback aborted with exit %s\n' "$rc" >&2
  recover_new_runtime || true
  exit "$rc"
}

cd "$APP"
trap 'handle_error $?' ERR
trap 'handle_error 130' INT
trap 'handle_error 143' TERM
trap 'handle_error 129' HUP
php artisan down --retry=60
verify_runtime_identity_file "$STATUS.tsv"
stop_targets
drain_fpm
capture_status "$QUIESCED" rollback_quiesced
verify_targets_stopped

mv "$APP" "$FAILED"
mv "$BACKUP" "$APP"
cd "$APP"
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan event:clear
php artisan config:cache
php artisan route:cache
php artisan view:cache
php artisan event:cache
php artisan queue:restart
systemctl reload php8.4-fpm
wait_for_fpm_ready
restart_expected
php artisan up
systemctl is-active --quiet php8.4-fpm nginx supervisor
verify_expected_runtime "$FINAL" rollback_final
trap - ERR INT TERM HUP
REMOTE
```

Rollback recovery repeats the PHP-FPM drain/reload after restoring the new code directory because the pre-restore reload can otherwise leave children serving the wrong code when OPcache timestamp validation is disabled.

Do not run `migrate:rollback`. If the migration itself damaged data or the previous code cannot operate on the new schema, restore the verified database backup under a separately approved data-recovery window and disclose the data-loss boundary.

### Frontend rollback

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
FRONTEND=/home/talana/www/talana-frontend
BACKUP=$(cat "/tmp/talana-last-frontend-backup-$RELEASE_ID")

trap 'exit 143' TERM
trap 'exit 129' HUP
[ -d "$BACKUP" ]
find "$BACKUP" -mindepth 1 -maxdepth 1 ! -name index.html \
  -exec cp -a {} "$FRONTEND/dist/" \;
install -m 644 "$BACKUP/index.html" "$FRONTEND/dist/index.html.tmp"
mv -f "$FRONTEND/dist/index.html.tmp" "$FRONTEND/dist/index.html"
REMOTE
```

### ZarAsan rollback

```bash
ssh "$SSH_TARGET" 'bash -s' "$RELEASE_ID" <<'REMOTE'
set -Eeuo pipefail
RELEASE_ID="$1"
ROOT=/home/talana/www/zarasan-landing
BACKUP=$(cat "/tmp/talana-last-zarasan-backup-$RELEASE_ID")

trap 'exit 143' TERM
trap 'exit 129' HUP
[ -d "$BACKUP" ]
find "$BACKUP" -mindepth 1 -maxdepth 1 ! -name index.html \
  -exec cp -a {} "$ROOT/dist/" \;
install -m 644 "$BACKUP/index.html" "$ROOT/dist/index.html.tmp"
mv -f "$ROOT/dist/index.html.tmp" "$ROOT/dist/index.html"
REMOTE
```

### Nginx rollback

Remove only the symlink created by this release if the new vhost caused the incident, restore the backed-up Nginx tree only for files this release changed, then run `nginx -t` before reload. Never overwrite unrelated projects' vhosts.

### Monitoring window

- [ ] **First 30 minutes:** Watch PHP-FPM/Nginx/Supervisor status, Laravel error log, platform/API access logs, queue depth, failed jobs, HTTP 5xx, login, CORS, and the health command.
- [ ] **First 24 hours:** Confirm scheduled `idempotency:prune` and `aml:expire-kyc` run exactly once, workers remain RUNNING, no stuck in-progress reservations grow unexpectedly, and no queue failures are attributable to the release.
- [ ] **Financial invariants:** For new gold-tender invoices, `total_amount` equals the full invoice item amount, `paid_amount` equals `total_amount`, `gold_tender_grams` equals product weight, and `cash_amount` equals wage + profit + tax. Ledger and wallet changes must agree with the transaction.
- [ ] **Custom-design invariants:** Every new `custom_design` quotation remains unpriced (`final_amount=0`) until expert pricing is intentionally implemented; no wallet, transaction, invoice, or ledger row is created by the draft endpoint.
- [ ] **Tenant invariants:** No new quotation, invoice, or wallet ledger entry is attributed to a tenant different from the selected product/request context.
- [ ] **Closeout:** Save final health output, browser evidence, checksums, migration batch, backup location, rollback addresses, and any incidents in the release manifest. Remove only session-created temporary artifacts after evidence is preserved.

---

## Final Approval Checklist

- [ ] All Tasks 1-4 are green with fresh test output.
- [ ] Full backend, frontend, and ZarAsan verification is green.
- [ ] Immutable release ID, manifests, and checksums exist.
- [ ] Production topology and scheduler mechanism are unambiguous.
- [ ] Backup is encrypted off-server and a MySQL 8 restore drill passed.
- [ ] The exact migration passed on a production-sized MySQL 8 clone.
- [ ] Production configuration is updated by variable name only.
- [ ] Rollback addresses and triggers are understood.
- [ ] Read-only production smoke and staging transactional smoke are authorized.
- [ ] The user gives final explicit approval to begin the production cutover.

Until every box is checked, the correct action is to stop at planning and implementation of the prerequisites—not deploy.
