# entra-allow-list

Stops people registering in Microsoft Entra External ID unless their email domain is on an allow-list.

Entra has no setting for this. It does let you hook into sign-up: part way through, it POSTs to an
endpoint of yours and does what the answer says. This is that endpoint.

```
person signs up  ->  Entra  ->  POST /entra/attribute-collection-start  ->  continue, or show a block page
```

The event is `OnAttributeCollectionStart`. It is part of sign-up, before the "tell us your name" page.
**It does nothing about accounts that already exist.**

Node, not Spring Boot, because the real one belongs in `web-api-marketplace`. It uses the same Express and
`jose` versions, so `src/entra/require-entra.js` and `src/routes/sign-up-hook.js` can be ported across.

## The demo, step by step

1. [Set up Entra](#1-set-up-entra) to call our check during sign-up
2. [Run this app on Render](#2-run-this-app-on-render), so Entra can reach the check
3. [The app accepts](#3-the-domains-it-accepts) `scrumconnect.com`, `hmcts.net` and `justice.gov.uk`
4. [Sign up from an accepted domain](#4-sign-up-from-an-accepted-domain) and land on the web app
5. [Sign up from any other domain](#5-sign-up-from-any-other-domain) and get the "not available" page

Proven in the `hmctsextsbox` tenant in December 2026.

### 1. Set up Entra

In the [Entra admin center](https://entra.microsoft.com). Choose the Render service name first, because its
address, `https://<render-host>`, is needed here.

#### The hook

**External Identities > Custom authentication extensions > Create a custom extension**:

| Field | Value |
|---|---|
| Event | `AttributeCollectionStart` |
| Name | `amp-allow-list-hook-<your-name>` |
| Target URL | `https://<render-host>/entra/attribute-collection-start` |
| Timeout and retries | leave at 2000 ms and 1 |
| API authentication | create a new app registration with the same name |

After creating it:

1. Open the hook and click **Grant permission**. It needs "Receive custom authentication extension HTTP requests".
2. Find the new app registration under **App registrations** and copy its **Application (client) ID** for step 2.
   This is not the **Custom extension ID** shown on the hook's own page.

#### The test app

This is what people sign in to. It is a separate app registration from the hook's.

1. **App registrations > New registration**:

   | Field | Value |
   |---|---|
   | Name | `amp-allow-list-test-app` |
   | Supported account types | Single tenant only |
   | Redirect URI | platform **Web**, `https://<render-host>/signed-in` |
   | Service management reference | leave blank |

2. **Authentication > Settings**: tick **ID tokens (used for implicit and hybrid flows)** and save. Leave **Access
   tokens** unticked, and **Allow public client flows** and **Enable native authentication** disabled. Sign-up hooks do
   not work with native authentication.
3. **API permissions**: `User.Read` is already there and is all it needs. Click **Grant admin consent for
   hmctsextsbox**, and check the status turns green.
4. Copy the **Application (client) ID** from **Overview**. It is the `<test-app-client-id>` in the sign-up link in
   step 4.

#### The test user flow

**External Identities > User flows > New user flow**:

1. Name it `amp-allow-list-test`, choose **Email with password**, and collect **Display Name**.
2. Open the flow and add the hook at **Before collecting information from the user**. Entra already has the verified
   email by then. The flow should read:

   ```
   Registration  ->  Collect email  ->  Verify email  ->  Attribute collection start (our hook)
                 ->  Collect Display Name  ->  Register user
   ```
3. Under **Applications**, add `amp-allow-list-test-app`. An app can only be in one user flow. The portal's search box
   does not find user flows, so go through the menu.

Do not use the `web-api-marketplace` flow. Everyone signing up in sbox goes through it.

### 2. Run this app on Render

**This demo runs on [Render](https://render.com), not on a laptop or in our clusters.** Entra calls the check over
the internet, so it needs a public HTTPS address. Create a **web service** from this repo's public address:

| Render setting | Value |
|---|---|
| Branch | `main` |
| Language | Node |
| Root directory | `entra-allow-list` |
| Build command | `npm ci --omit=dev` |
| Start command | `npm start` |
| Health check path | `/health` |
| Environment variable `ENTRA_AUDIENCE` | the client id of the hook's app registration |

Leave `ENTRA_CALLER_APP_ID` unset, so only Entra is let in. There are no secrets to set.

An idle free instance goes to sleep, and Entra only waits 2 seconds and retries once. Wake it before each test:

```bash
curl -i https://<render-host>/health
```

### 3. The domains it accepts

`scrumconnect.com`, `hmcts.net` and `justice.gov.uk`. Set `ALLOW_LIST_DOMAINS` on Render to change them. The log
shows the list in use:

```
Allowed domains: scrumconnect.com, hmcts.net, justice.gov.uk
```

The whole domain has to match: `hmcts.net` lets in neither `sub.hmcts.net` nor `evilhmcts.net`.

### 4. Sign up from an accepted domain

Open this in a private window and choose **No account? Create one**:

```
https://hmctsextsbox.ciamlogin.com/d44f885c-4fac-47bf-afde-d7d861ec4d7b/oauth2/v2.0/authorize?client_id=<test-app-client-id>&nonce=allowlisttest&redirect_uri=https%3A%2F%2F<render-host>%2Fsigned-in&scope=openid%20profile%20email&response_type=id_token&prompt=login
```

Enter the emailed code and a name, and Entra redirects to this app's `/signed-in` page: **"Welcome to your
application [name]"**. The browser reads the token itself, so it never reaches Render. **Sign out** ends the Entra
session.

```
Sign-up allowed: domain "scrumconnect.com"
```

Do not use the portal's own **Run user flow** link. It points at `external.sandbox.platform.hmcts.net`, which has no
public address.

### 5. Sign up from any other domain

Same link, with an address that is not on the list. After the emailed code, Entra shows our message and creates no
account:

![Registration is not available. You need an email address from an approved organisation to register.](docs/registration-not-available.png)

```
Sign-up blocked: domain "example.com"
```

The log has the domain, never the full address.

## Before using this for real

- **What Entra does when the check is down is not known.** Microsoft's guide does not say. Test it by suspending the
  Render service and signing up with a new address. If Entra lets people in, the web app needs its own check too.
- **Entra sends the email as `emailAddress`**, not `email` as Microsoft's example shows. Read only `email` and
  everybody is blocked, so always test an accepted domain as well as a blocked one.
- Microsoft's guide still calls this event a preview.
- Render is outside HMCTS hosting, and Entra sends it the email address and IP of whoever is signing up. Use test
  accounts only.
- Afterwards, delete the Render service, the hook and its app registration, the test flow, the test app and the test users.

## Who may call it

The endpoint has to be public, so every call must carry a token that passes all of these:

| Claim | Must be |
|---|---|
| signature, `exp` | valid against the tenant's published keys |
| `iss` | our tenant. External ID puts the tenant id in the host name: `https://<tenant id>.ciamlogin.com/<tenant id>/v2.0` |
| `aud` | the app registration made for the hook |
| `azp` | `99045fe1-7639-4a75-9d4a-577b6ca3810f`, Microsoft's own app that calls sign-up hooks |

Without the `azp` check, any app in the tenant able to get a token for this API could call it. A refused
call logs the claim that was wrong.

## Check the code on a laptop

This tests the token check and the answers, not the hook itself. Entra cannot reach a laptop, so it plays Entra's part using an app you hold the secret for.
`ENTRA_CALLER_APP_ID` accepts that app in place of Microsoft's. Never set it on Render.

```bash
npm install
export ENTRA_CLIENT_ID=74afcacd-e439-47f4-ba67-2c75d4306468   # amp-client-onboarding in sbox
export ENTRA_CLIENT_SECRET=...
ENTRA_AUDIENCE=$ENTRA_CLIENT_ID ENTRA_CALLER_APP_ID=$ENTRA_CLIENT_ID npm start
```

In another terminal with the same two exports:

```bash
./try-it.sh ada@hmcts.net ada@example.com
```

## Settings

| Setting | Default |
|---|---|
| `ENTRA_AUDIENCE` | *required* |
| `ALLOW_LIST_DOMAINS` | `scrumconnect.com,hmcts.net,justice.gov.uk` |
| `ENTRA_ISSUER`, `ENTRA_JWKS_URI`, `ENTRA_SIGN_OUT_URL` | the `hmctsextsbox` tenant |
| `ENTRA_CALLER_APP_ID` | Microsoft's sign-up hook caller |
| `PORT` | `3200`, or whatever Render sets |

## Microsoft's documentation

- [Custom authentication extensions](https://learn.microsoft.com/en-us/entra/identity-platform/custom-extension-overview)
- [Set up an attribute collection extension](https://learn.microsoft.com/en-us/entra/identity-platform/custom-extension-attribute-collection)
- [Request and response format](https://learn.microsoft.com/en-us/entra/identity-platform/custom-extension-onattributecollectionstart-retrieve-return-data)
