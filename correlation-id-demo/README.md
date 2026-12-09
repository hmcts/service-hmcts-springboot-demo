# correlation-id-demo

Demonstrates the full correlation ID lifecycle across an HMCTS service.

The rule this demo implements is on Confluence: [Tracing](https://hmcts.atlassian.net/wiki/spaces/AMP/pages/407765125).

## Why correlation IDs matter

A correlation ID is a single value that follows a request end-to-end — across HTTP hops, through async queues, into every log line. Without one, tracing a failure across microservices means guessing which log lines belong together. With one, you can filter any log aggregator to a single ID and see the exact chain of events.

## What this demo shows

### 1. The rule — `CorrelationId`
A valid `X-Correlation-Id` is 32 to 64 characters of letters, digits, `.`, `_` or `-` (`^[A-Za-z0-9._-]{32,64}$`). A UUID is 36 characters and a hyphenless one is 32, so both qualify — but the value need not be a UUID, so never type the header as `format: uuid` or a valid ID that isn't a UUID is rejected. Anything shorter than 32 characters is invalid and gets replaced, the same as a missing or blank one. The pattern lives here so the filter, the interceptor and the tests share one definition.

### 2. Inbound — `TracingFilter`
Runs at highest precedence on every HTTP request (except `/` and `/actuator/*`).
- If `X-Correlation-Id` is present and meets the rule → uses it, UUID or not.
- If absent, blank, too short, too long or holding other characters → generates a new UUID once and logs it.
- Puts the ID into SLF4J MDC so it appears automatically in every log line for that request thread.
- Echoes the ID back in the response header so callers can correlate too.
- Runs on error dispatches as well, so a 400 or a 404 carries the ID. The resolved ID is kept on the request, so the error response carries the same value as the first dispatch rather than a fresh one.
- Clears the MDC in a `finally` block to avoid thread-pool leakage.

### 3. Logging — `logback.xml`
Uses `logstash-logback-encoder` with the `<mdc/>` provider. This means `X-Correlation-Id` is emitted as a structured JSON field on every log event — no manual interpolation needed.

```json
{ "X-Correlation-Id": "abc-123", "timestamp": "...", "message": "Processing request" }
```

### 4. Outbound — `OutboundTracingInterceptor`
A `ClientHttpRequestInterceptor` that reads the correlation ID from MDC and sets it as a header on every outbound `RestClient` / `RestTemplate` call. It applies the same rule: when MDC holds nothing usable — a call from a scheduler, a queue consumer or any thread the filter never touched — it generates an ID rather than sending a null header. Register it on your client bean:

```java
RestClient.builder()
    .requestInterceptor(outboundTracingInterceptor)
    .build();
```

This ensures downstream services receive the same ID and can continue the trace.

## What this demo does NOT include (but production services must)

### Queue propagation
When a message is placed on an Azure Service Bus queue, the HTTP request thread ends — so MDC is lost. To preserve the correlation ID:

1. **On send** — embed the correlation ID in the message payload (e.g. a `correlationId` field in the wrapper object).
2. **On receive** — the queue processor extracts the ID from the payload and restores it to MDC before any processing begins, then clears it in a `finally` block.

This pattern is implemented in `service-cp-crime-hearing-results-document-subscription` — see `ServiceBusClientService` (send) and `ServiceBusProcessorService` (receive).

### Async threads
`MDC` is thread-local. If you use `@Async`, `CompletableFuture`, or virtual threads you must copy the MDC context manually before handing off:

```java
Map<String, String> context = MDC.getCopyOfContextMap();
executor.submit(() -> {
    MDC.setContextMap(context);
    try { ... } finally { MDC.clear(); }
});
```

## In your OpenAPI spec

Declare `X-Correlation-Id` as an optional request header on every operation and as a header on every response, errors included, as a string with `pattern: '^[A-Za-z0-9._-]{32,64}$'`, `minLength: 32` and `maxLength: 64`. The [Tracing guidance](https://hmcts.atlassian.net/wiki/spaces/AMP/pages/407765125) has the `components` block to copy.
