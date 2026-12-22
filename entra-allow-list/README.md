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

## Where it runs: Render

**This demo is meant to run on [Render](https://render.com), not on a laptop or in our clusters.** Entra calls
the hook over the internet, so it needs a public HTTPS address, and Render gives it one without a Flux or
Front Door change. It is for proving the hook against the sbox tenant only. Not yet deployed.

Create a Render **web service** from this repo:

| Render setting | Value |
|---|---|
| Language | Node |
| Root directory | `entra-allow-list` |
| Build command | `npm ci --omit=dev` |
| Start command | `npm start` |
| Health check path | `/health` |
| Environment variable `ENTRA_AUDIENCE` | the hook's app registration client id. Any placeholder will do until it exists |

Render sets `PORT` itself. Leave `ENTRA_CALLER_APP_ID` unset, so only Entra is let in.

- **No secrets.** Every setting is a public id or a domain name.
- **Made-up accounts only.** Entra sends the email address and IP of whoever is signing up, and Render is
  outside HMCTS hosting.
- **Wake it first.** An idle free instance goes to sleep, so open `https://<render-host>/health` before each test.
- **Delete it afterwards**, along with the hook in Entra. The real one belongs in `web-api-marketplace`.

## Connect it to Entra

Not yet done against sbox. These steps are from Microsoft's guide.

1. In the Entra admin center: **External Identities > Custom authentication extensions > Create**. Choose
   `AttributeCollectionStart`, give it `https://<render-host>/entra/attribute-collection-start`, let it create an
   app registration, and grant the permission it asks for.
2. In Render, set `ENTRA_AUDIENCE` to that app registration's client id.
3. Under **User flows**, add the extension at **Before collecting information from the user**.

Give the test app the redirect URI `https://<render-host>/signed-in` (platform **Web**, **ID tokens** ticked). It
welcomes whoever just signed up by name and shows what Entra says about them. The sign-in link needs
`scope=openid profile email`, or Entra leaves the name out. The browser reads the token itself, so it never reaches Render.
Its **Sign out** button ends the Entra session.

Use a separate user flow and test app for step 3. The `web-api-marketplace` flow is shared by everyone
signing up in sbox.

Microsoft's guide still calls this event a preview, and does not say what happens to a sign-up when the
endpoint is down. Find that out in sbox before relying on it.

## What it does

| Email | Answer |
|---|---|
| domain is on the list | `continueWithDefaultBehavior` |
| any other domain, or no email | `showBlockPage` with a title and message |

The whole domain has to match: `hmcts.net` lets in neither `sub.hmcts.net` nor `evilhmcts.net`. Email
addresses are never logged.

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
| `ALLOW_LIST_DOMAINS` | `hmcts.net,justice.gov.uk` |
| `ENTRA_ISSUER`, `ENTRA_JWKS_URI`, `ENTRA_SIGN_OUT_URL` | the `hmctsextsbox` tenant |
| `ENTRA_CALLER_APP_ID` | Microsoft's sign-up hook caller |
| `PORT` | `3200`, or whatever Render sets |

## Microsoft's documentation

- [Custom authentication extensions](https://learn.microsoft.com/en-us/entra/identity-platform/custom-extension-overview)
- [Set up an attribute collection extension](https://learn.microsoft.com/en-us/entra/identity-platform/custom-extension-attribute-collection)
- [Request and response format](https://learn.microsoft.com/en-us/entra/identity-platform/custom-extension-onattributecollectionstart-retrieve-return-data)
