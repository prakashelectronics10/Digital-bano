# Digital Bano

A Next.js website with English and Hindi pages, a filterable portfolio, project inquiries, and consultation bookings. The same Next.js backend serves the Flutter admin app.

## Run locally

Use Node.js 22 and npm. In PowerShell, run the following commands from the `website` folder. Copy the environment template if you are setting up `.env.local` for the first time.

```powershell
npm install
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
```

Open the [English homepage](http://localhost:3000/) or the [Hindi homepage](http://localhost:3000/hi).

If port 3000 is already in use, run `npm run dev -- --port 4180` and open the matching URL on port 4180.

Run the checks and preview the production build with these commands.

```powershell
npm run lint
npx tsc --noEmit
npm test
npm run build
npm start
```

## Project structure

```text
app/
  (english)/              English homepage, privacy policy, and terms
  (hindi)/hi/             Hindi homepage, privacy policy, and terms
  api/inquiries/          Validates and delivers project inquiries
  api/appointments/       Availability and confirmed consultation bookings
  api/admin/              Sessions, settings, password reset, biometrics, and media
  components/             Page sections, shared UI, and service content
  lib/                    Contact settings, validation, portfolio, and metadata
  globals.css             Shared design tokens and base styles
  sitemap.ts              Localized sitemap
  robots.ts               Crawler directives
public/                   Site assets
.env.example              Environment template
```

## Environment and inquiry delivery

- `DIGITAL_BANO_SITE_URL` is the canonical HTTPS origin for the production site. It supplies the domain for metadata, the sitemap, and crawler directives.
- `DIGITAL_BANO_EMAIL` adds the public email link. `DIGITAL_BANO_WHATSAPP` adds the WhatsApp link and takes the business number in E.164 format. `DIGITAL_BANO_INSTAGRAM_URL` and `DIGITAL_BANO_LINKEDIN_URL` accept full HTTPS profile URLs. Empty values omit their links.
- **Resend** uses `INQUIRY_RESEND_API_KEY`, `INQUIRY_FROM_EMAIL` from a verified sender domain, and `INQUIRY_TO_EMAIL` for the incoming leads. The recipient defaults to `DIGITAL_BANO_EMAIL` if left blank. [Resend Send Email API](https://resend.com/docs/api-reference/emails/send-email) · [Verify a Resend domain](https://resend.com/docs/dashboard/domains/introduction)
- **HTTPS webhook** uses `INQUIRY_WEBHOOK_URL` and the optional `INQUIRY_WEBHOOK_TOKEN` for bearer authentication. The webhook takes precedence when both providers are configured. It receives `name`, `email`, `phone`, `business`, `service`, `budget`, `description`, and `consultationDate` as JSON. Return a 2xx status after accepting the inquiry and use the `Idempotency-Key` header to deduplicate unchanged retries.

The consultation form requires an available appointment slot. Submission reserves it and creates a request for the admin to review. The admin can accept or reject from Appointment Details. Acceptance queues a customer confirmation email using the existing Brevo sender configuration. Configured Resend or webhook inquiry delivery can separately forward the request to the admin. Public email and WhatsApp links remain available for direct contact. Keep API keys and tokens in `.env.local` during development and the hosting provider’s server environment in production.

## Credentials for client integrations

The portfolio, integration illustrations, and WhatsApp conversation demonstrate agency capabilities. A live client integration requires separate implementation and depends on API availability, provider approval, and the client’s own credentials.

- **Payments** use credentials from the client’s merchant account. These include a key ID and secret for Razorpay, API keys for Stripe, an app ID and secret for Cashfree, a merchant key and salt for PayU, or a client ID and secret for PayPal. Match the credentials to the test or live environment and configure webhook signing where the provider requires it. [Razorpay](https://razorpay.com/docs/payments/dashboard/account-settings/api-keys) · [Stripe](https://docs.stripe.com/keys) · [Cashfree](https://www.cashfree.com/docs/api-reference/authentication) · [PayU](https://docs.payu.in/docs/generate-merchant-key-and-salt-on-payu-dashboard) · [PayPal](https://developer.paypal.com/studio/checkout/standard/getstarted?backend=node)
- **WhatsApp Cloud API** uses a Meta app, a WhatsApp Business Account, a registered phone number and its ID, and a production access token. Inbound automation also requires webhook setup. [Meta WhatsApp Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started)
- **OpenAI** uses an API key from the client’s OpenAI project, stored server-side. [OpenAI API authentication](https://developers.openai.com/api/reference/overview#authentication)
- **CRM and other tools** use the permissions and credentials required by the selected provider. For example, CRM integrations can use an authorized OAuth app with scoped tokens, while shipping, SMS, and cloud services use their own provider credentials. [Zoho CRM OAuth](https://www.zoho.com/crm/developer/docs/api/v8/oauth-overview.html) · [Salesforce REST OAuth](https://developer.salesforce.com/docs/atlas.en-us.api_rest.meta/apexcode/intro_oauth_and_connected_apps.htm)

## Before deploying

Deploy on a host that supports Next.js route handlers. Set the canonical origin, verified business contact details, and one inquiry delivery provider before building the site. Rebuild after changing public settings so that the prerendered pages reflect the new configuration. Confirm a test inquiry arrives in the intended inbox or webhook destination. Review the English and Hindi privacy policy and terms against the business’s actual practices before publishing.

## Google Search Console

The public route catalog generates `/sitemap.xml` for the English and Hindi pages. The sitemap lists canonical URLs, reciprocal language links and the visible service detail pages. `/robots.txt` publishes the sitemap URL.

1. Verify the `digitalbano.online` Domain property with the DNS TXT record supplied by Google. For a URL-prefix property at `https://digitalbano.online`, you can instead set `GOOGLE_SEARCH_CONSOLE_VERIFICATION` on the host to the `content` value from the HTML verification tag and redeploy before clicking **Verify**. Keep the verification method in place.
2. Once the new pages are live, open [the sitemap](https://digitalbano.online/sitemap.xml) and confirm it lists `/learn-more`, `/portfolio` and their Hindi equivalents. Submit the sitemap URL under **Sitemaps** in the verified property. If it is already submitted, check the last read date and status there.
3. **Success** means Google could read the sitemap. Use **Page indexing** to monitor discovered URLs and **URL Inspection** to check individual pages. Request indexing from that tool for an important new page when needed. [Google's Sitemaps report guide](https://support.google.com/webmasters/answer/7451001)

## Admin, appointments, and Spaces

The sibling Flutter app manages published projects in Selected Work. It lists only projects created through the admin API. The original concept projects continue to use their existing previews on the website. New entries appear under All Projects and their selected category. A custom category appears as a website filter when it has a published project.

Set these variables in the website's `.env.local` and in your hosting provider's server environment. Restart the website after editing local settings.

- `MONGODB_URI` points to a MongoDB replica set or sharded cluster with transaction support, such as Atlas. `MONGODB_DB` defaults to `digital_bano`. Grant the backend read and write access and permission to create indexes in that database. [MongoDB transaction requirements](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` come from the Digital Bano Cloudinary product environment. The server key needs access to search, inspect, upload, and delete image assets. Spaces lists publicly deliverable uploads for reuse on the website. It accepts JPEG, PNG, and WebP up to 4 MiB per image. Uploads use the `digital-bano-portfolio/` public-ID prefix. [Search API](https://cloudinary.com/documentation/search_method) · [Upload and deletion API](https://cloudinary.com/documentation/image_upload_api_reference)
- `ADMIN_APP_PASSWORD` is the server-side master password. Enter it on the same Flutter sign-in screen as the optional custom password. The custom password is stored in MongoDB as a salted scrypt hash. Set a new `ADMIN_APP_PASSWORD` in the hosting environment and restart or redeploy the backend as your host requires. Existing master-based sessions and biometric credentials are invalidated once the updated environment is active. The Flutter app can use the new password with its installed build.
- `PORTFOLIO_ADMIN_TOKEN` is the optional bearer credential for existing direct Selected Work clients. Use a separate value from the master password. The Flutter app uses MongoDB-backed access and refresh tokens.
- `ADMIN_EMAIL` is the sole password reset recipient. In Brevo, create an API key, verify or authenticate the sending domain and register the sender address. Set `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, optional `BREVO_SENDER_NAME`, and `PASSWORD_RESET_OTP_SECRET`. Generate the dedicated reset secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and keep the output in the server environment. [Brevo transactional email](https://developers.brevo.com/docs/send-a-transactional-email) · [Brevo sender authentication](https://help.brevo.com/hc/en-us/articles/12163873383186)

To enable booking, open **Settings → Appointment Settings** in Flutter, set working days and hours, save the schedule, and turn on **Accept Appointment Bookings**. The initial timezone is `Asia/Kolkata`. Visitors see saved availability on their next request. New bookings store start and end times in UTC. Booking submission and schedule edits serialize through a MongoDB transaction. `appointments` and `appointment_settings` and their indexes initialize as needed. Authentication initializes `admin_credentials`, `admin_sessions`, `admin_biometric_keys`, `admin_rate_limits`, and `admin_auth_audit` as needed. The existing portfolio collections remain compatible with image records created before Spaces.

To reset the custom password, open **Settings → Security → Reset Password**, request the code, verify it within five minutes, and enter the new password. The server revokes existing app sessions, refresh tokens, and biometric credentials after the reset. Sign back in and re-enable biometrics on each device that should have it.

Spaces checks saved website content and synced draft image references before deletion. Project writes and media deletion claims share a MongoDB transaction. The backend creates its media collections as needed and reads legacy Cloudinary URLs from existing content. It sends the immutable asset ID to Cloudinary with CDN invalidation enabled. An interrupted deletion is safe to retry from image details. Media references from drafts saved offline on another device become visible to the server once that device reconnects and syncs. The app rechecks availability when restoring a draft and the website checks it again on publish.

### Website content management

The Admin App can manage **Our Services**, **Integrations & Automation**, and **FAQs** using the existing revocable admin session. Original services can be edited and stay visible. Original integrations retain their website copy, icons and technology chips. All FAQ entries can be edited, reordered or deleted.

The backend initializes original services and FAQs once when an admin first opens or writes to those sections. Public pages can show their original content before that first use. Published service edits, custom integrations and FAQs are stored in MongoDB. Existing credentials and a transaction-capable MongoDB connection are sufficient. A FAQ section intentionally cleared by the admin stays empty.

- `GET /api/admin/website-content/{services|integrations|faqs}` lists the selected section with permissions, item versions and the FAQ order revision.
- `POST` publishes a new item and accepts a UUID v4 request ID for safe retries. `PATCH /api/admin/website-content/{kind}/{id}` checks the current item version before saving. `DELETE` on the item route requires the current version as a query parameter.
- `PUT /api/admin/website-content/faqs` updates the display order using the current list revision and all visible FAQ IDs in the intended order.
- Icon uploads use Spaces. Publishing validates the Cloudinary asset ID under the same MongoDB guard as image deletion. Published service icons, integration icons and technology chip icons, and synchronized draft images appear in Spaces usage.

The English and Hindi homepages use server-rendered content, with English fallback where an item has no Hindi translation. Publishing expires the Next.js content tag for both locales. FAQ structured data follows the published questions and their display order. During temporary database outages, the site can render the original service and integration sections. The FAQ section is omitted on a fresh failed read because its current entries cannot be confirmed.

### Integration tests

The website-content migration and media race tests accept a disposable localhost replica set in `DIGITAL_BANO_TEST_MONGODB_URI` and mock Cloudinary mutations.

`npm test` runs the website tests. The MongoDB integration tests use temporary databases and require credentials authorized to create and clean up those databases. For appointment integration, set `APPOINTMENT_MONGO_TEST=1` and run `node --env-file=.env.local --experimental-transform-types --test tests/appointment-schedule.test.mjs tests/appointment-storage.test.mjs`. For authentication integration, set `DIGITAL_BANO_TEST_MONGODB_URI` to a test-cluster connection string and run `node --test tests/admin-auth.test.mjs`. The auth suite mocks Brevo delivery. For a read-only media library test, set `SPACES_CLOUDINARY_TEST=1` and run `node --env-file=.env.local --test tests/spaces.test.mjs`. To test deletion races with Cloudinary mocked, set `SPACES_TEST_MONGODB_URI` to your test replica set and run `node --test tests/spaces.test.mjs`. Keep test credentials outside source control.

## Website analytics

Home → Website Analytics reports visit sessions over rolling 7-day, 30-day and 365-day periods. An anonymous random ID is stored in the browser tab so reloads and language switches share a visit. The ID rotates after 30 minutes of inactivity. Views count visits that did not meet the engagement criteria. Viewers count visits that scrolled at least 75% of the homepage, spent at least 45 seconds with the page visible and scrolled at least 25%, or successfully submitted an appointment request.

Interest rate is engaged visits divided by all tracked visits. Appointment booking rate is visits with at least one newly submitted appointment request divided by all tracked visits. The server records successful requests after the booking is saved and does not count repeated submissions with the same booking request ID. Both rates are unavailable when the period contains zero tracked visits. These measurements count sessions in the selected period by when they started and begin with the deployment of tracking.

The collector honors Global Privacy Control and does not save IP addresses, user agents, contact information, or booking IDs. It ignores prefetches and recognizably automated browsers. Anonymous visit rows expire automatically after 366 days. The dashboard uses the authenticated `GET /api/admin/analytics?period=7d` endpoint. Existing MongoDB configuration is sufficient. Run `npm test` for input and auth checks. Set `DIGITAL_BANO_TEST_MONGODB_URI` to a disposable localhost replica to also test visit deduplication, rollups, and attribution after real synthetic bookings.

## Appointment notifications

Enable Firebase Cloud Messaging API for the Firebase project used by the Android app. Set `FIREBASE_PROJECT_ID` on the backend. Use Application Default Credentials with a service identity authorized to send FCM messages, or configure `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` as server-side secrets. `GOOGLE_APPLICATION_CREDENTIALS` can point to a securely mounted credential file for Application Default Credentials. The cloud service identity needs permission to send on the Firebase project. [FCM HTTP v1 configuration](https://firebase.google.com/docs/cloud-messaging/send/v1-api)

Deploy the backend with its Firebase settings and `NOTIFICATION_CRON_SECRET` in the hosting environment. For scheduling without a Google Cloud billing account, create a job on cron-job.org with the deployed HTTPS URL ending in `/api/internal/notification-jobs`, a one-minute interval, HTTP `POST`, and a custom `Authorization` header with value `Bearer <NOTIFICATION_CRON_SECRET>`. Leave the request body empty. Run a test and confirm HTTP 200. A `processed` count of zero means no job was due on that run. [cron-job.org schedule, custom requests, and test runs](https://cron-job.org/en/)

The worker checks due jobs against the latest appointment and reminder preferences. Each registered device receives one reminder for an appointment's scheduled start, even if the job is retried or the lead time changes. The reminder shows the time remaining at delivery. Firebase credentials, an accessible HTTPS backend, and an active scheduler are required for scheduled delivery with the app closed.

For local reminders, start the website and sign in through the Firebase-configured Android app. Run this loop in a second PowerShell terminal from `website`. It checks the queue while the PC and website are running. Press **Ctrl+C** to stop it.

```powershell
while ($true) {
  node --env-file=.env.local -e "fetch('http://127.0.0.1:3000/api/internal/notification-jobs',{method:'POST',headers:{Authorization:'Bearer '+process.env.NOTIFICATION_CRON_SECRET},signal:AbortSignal.timeout(30000)}).then(async r=>console.log(r.status,await r.text())).catch(e=>console.error(e.message))"
  Start-Sleep -Seconds 60
}
```

For isolated notification integration tests, set `NOTIFICATION_MONGO_TEST=1` and run `node --env-file=.env.local --test tests/appointment-notifications.test.mjs`. This uses the configured MongoDB cluster with a temporary test database and a mocked Firebase sender.

In the Flutter project, run `flutter pub get`, then `flutter run` on the Android emulator with this website running locally. Enter the admin password. Release builds use the deployed HTTPS website. Upload a JPEG, PNG, or WebP image up to 4 MiB. A 1600 × 900 image matches the website’s 16:9 preview. Optional Hindi text falls back to the corresponding English field.
