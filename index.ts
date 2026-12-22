/**
 * Trigger configuration. Regular functions specify exactly one of route, model, cron, action, or launch.
 * Workflows use `kind: "workflow"` with a class entrypoint instead.
 */
export type SwellConfig = SwellFunctionConfig | SwellWorkflowConfig;

export interface SwellFunctionConfig {
  kind?: "function";
  description?: string;
  /** scope this function to a specific app extension (multi-extension apps only) */
  extension?: string;
  route?: {
    /** default `false` — requires secret key auth; set true to expose without auth */
    public?: boolean;
    methods?: [SwellRequestMethod, ...SwellRequestMethod[]];
    /** allow-list of incoming header names to forward; omit to forward all */
    headers?: string[];
    cache?: {
      /** ms, GET only; defaults to 5000 ms when omitted — set 0 to disable */
      timeout?: number;
    };
  };
  model?: {
    /**
     * * async: `review.created`;
     * * hook: `before:review.created` / `after:review.created`, or `apps/<app_id>/reviews/before:review.created` (fully qualified for app-own models)
     */
    events: [string, ...string[]];
    /** MongoDB-style filter; may reference `$record`, `$data`, `$event`, `$settings`, `$formula` */
    conditions?: object;
    schedule?: {
      /** date field for delayed execution */
      formula: string;
    };
    sequence?: number;
    /** narrows `$event.data` for custom events to the listed fields (has no effect on standard `created`/`updated`/`deleted` events) */
    fields?: [string, ...string[]];
    compatibilities?: [string, ...string[]];
  };
  cron?: {
    /** cron expression, e.g. `0 0 * * *` */
    schedule: string;
    /**
     * MongoDB-style filter checked before each scheduled run; when it doesn't match, the run is skipped with no invocation or log.
     * May reference `$settings` (the app's settings) and `$env` (`live` or `test`); `$formula` is not supported.
     * Runs are always skipped while the app is switched off.
     * @example { $settings: { connection: { enabled: true }, api_key: { $exists: true } } }
     */
    conditions?: object;
  };
  /**
   * Run by app actions that name this function: settings `actions`, content view `actions`/`extra_actions`/`bulk_actions`, and `type: "action"` fields.
   * Receives `req.data.$action` (see `SwellActionContext`) plus the action's modal field values; return `{ message }` to show it to the admin user.
   * Only admin users can run actions: `$call` and the storefront function gateway refuse action functions. The admin waits for the result, so keep runs within `timeout`;
   * for longer work, name a workflow that sets `action` instead (see `SwellWorkflowConfig`).
   * Set `action: true`; the object form is for options the trigger may get later.
   */
  action?: true | Record<string, never>;
  /**
   * Run by Swell's launch runner at each step of a scheduled launch that changes what this app owns (a storefront app's design).
   * Receives `req.data` `{ phase, launch_id, item_id, ... }` with `phase` one of `prepare`, `check`, `stage`, `status`, `pin_live`, `done`, `release`;
   * each phase must be idempotent per launch, item and phase, answer JSON within about 8 s, and leave longer work to the next `status` call.
   * First-party storefront apps only, one per app; `$call` and the storefront function gateway refuse launch functions.
   * Set `launch: true`.
   */
  launch?: true;
  /** ms; 1000–10000 (default 10000). Values above 10000 (up to 20000) are platform-enabled and set outside this field. */
  timeout?: number;
}

/**
 * Workflow declaration.
 * The file default-exports a class with `run(req, step)` instead of a handler function.
 * Workflows run only after `swell app push`: they do not execute under `swell app dev`.
 */
export interface SwellWorkflowConfig {
  kind: "workflow";
  description?: string;
  route?: never;
  model?: never;
  cron?: never;
  launch?: never;
  /**
   * Run by app actions that name this workflow. Each action starts a run and returns right away;
   * the run gets the action's `modal.fields` values and `$action` (see `SwellActionContext`) in `req.data`, and `req.workflow.trigger` is `"action"`.
   * `req.data` has the same 128 KB limit as `workflows.create()` params, so a bulk action on a few thousand selected ids fails with `workflow_params_too_large`.
   * Under `swell app dev`, actions start the pushed version of the workflow.
   * Set `action: true`; the object form is for options the trigger may get later.
   */
  action?: true | Record<string, never>;
  extension?: never;
  timeout?: never;
}

export interface SwellStore {
  id: string;
  url: string;
  admin_url: string;
}

export interface SwellApp {
  /** the app's page in the dashboard, in the environment of the request */
  admin_url: string;
  /** the address of the app's installation in the environment of the request, where its frontend, if it has one, and its components are served */
  frontend_url: string;
}

/**
 * Platform context of a call made by one of this app's components
 * (the `Swell-Context` header). The platform forwards the header only after
 * verifying its signature, app and store.
 */
export interface SwellContext {
  appId: string;
  installationId: string;
  storeId: string;
  /** The signed-in admin user the component runs for, or null */
  storeUser: { storeId: string; userId: string } | null;
  storefrontId?: string;
  /** Where the calling component runs; 'admin' for admin content fields */
  surface?: "admin" | "checkout" | "storefront";
  /** On a checkout call: the cart the shopper's checkout addresses */
  cartId?: string;
  /** On a storefront or checkout call: the signed-in shopper's account, unset for a guest */
  accountId?: string;
  /** On a checkout call: the host of the checkout page the component runs on, `host[:port]`, lowercase; unset when Swell can't confirm the store is served on it */
  checkoutHost?: string;
  /** The host of the app's own address the component's call came through, `host[:port]`, lowercase */
  appHost?: string;
}

/** Event metadata attached to `req.data` for model triggers */
export interface SwellEvent {
  /** Event id. Absent on synchronous hook invocations. */
  id?: string;
  /** e.g. `review.created` */
  type: string;
  /** e.g. `reviews` or `apps/<app_id>/reviews` */
  model: string;
  app_id?: string;
  /** present only on synchronous hook invocations */
  hook?: "before" | "after";
  /**
   * Record data of the event, absent on synchronous hook invocations:
   * * `created`/`deleted`: full record snapshot;
   * * `updated`: changed fields only;
   * * custom: the subset declared in the model event's `fields`
   */
  data?: Record<string, any>;
  /** Event delivery state. Absent on synchronous hook invocations. */
  delivery?: {
    /** The number of attempts to send the event to the function (`0` on first delivery, increments on each retry) */
    attempts: number;
    /** The date of the first failure to send the event to the function */
    date_first_failed?: string;
  };
}

/** Request context available in all function handlers */
export declare class SwellRequest {
  originalRequest: Request;
  /** Cloudflare Worker execution context. Use `waitUntil()` to run work after the response returns (logs, metrics, non-blocking side effects) */
  context: any;

  /**
   * HTTP request layer (routes).
   *
   * On model/cron triggers method is 'POST', headers carry the platform envelope, url/id are populated but not meaningful to author code.
   */

  /** parsed request URL — use `url.pathname`, `url.searchParams`, etc. */
  url: URL;
  /** uppercase HTTP method (e.g. `GET`, `POST`) */
  method: string;
  /** incoming request headers; on routes filtered by `route.headers` allow-list when set */
  headers: Headers;
  referrer: string | undefined;
  credentials: string | undefined;
  /** `Swell-Request-ID` for log correlation across function invocations */
  id?: string;

  /** Slug-form app id (e.g. `"klaviyo"`); matches keys in `record.$app[...]`. */
  appId?: string | null;
  storeId?: string | null;
  /** `"test"` in the test environment, null in live */
  environmentId: string | null;
  accessToken?: string | null;
  publicKey?: string | null;
  store: SwellStore;
  app: SwellApp;
  /** the shopper's session on a route called through the storefront address, `{}` when no shopper is signed in; on other calls null, unless the caller sends its own `Swell-Session` header */
  session?: { account_id?: string; [key: string]: any } | null;
  /**
   * Set when one of this app's components made the call, otherwise null.
   * Route functions called with it do not need `route.public`. Use
   * `verifySwellContext` from `@swell/apps-sdk` when the function needs
   * cryptographic proof itself.
   */
  swellContext: SwellContext | null;
  /**
   * The app's secrets, set with `swell app secret set`: the developer's
   * credentials, the same for every store and environment. A missing secret is
   * `undefined`. Empty in functions running under `swell app dev`: secrets go
   * only to Swell's workers. Don't log them, return them or copy them into
   * records or settings.
   */
  appSecrets: Readonly<Record<string, string | undefined>>;
  /** OAuth through Swell's relay: one callback URL per app, for every store */
  oauth: SwellOAuth;
  apiHost: string;
  logParams?: object;
  /** `true` when invoked via `swell app dev` local proxy; `false` in production. Useful for dev-only branches (mock external APIs, skip destructive writes) */
  isLocalDev: boolean;
  /** authenticated platform client */
  swell: SwellAPI;
  /** Parsed JSON body as object, or raw text string when body isn't JSON. model events and hooks: the same object as `data`. cron: empty `{}`. */
  body: SwellData | string;
  /**
   * Request body text. On a route called through the storefront gateway, this is the exact body the caller sent (JSON, XML, text…), decoded as UTF-8
   * without a leading byte order mark, so verify HMAC/webhook signatures against it: re-stringifying `body` won't byte-match.
   * `application/x-www-form-urlencoded` bodies, `swell api` calls and model events arrive re-serialized as JSON.
   */
  rawBody: string;
  /**
   * Trigger payload. model events: the record as stored + `$event`. hooks: the values the write sets (the record on a delete) + `$event`, and `$record` with the record before an update. cron: empty. route: body and query, query keys overwrite body keys. action: modal field values + `$action`.
   * When body/query precedence matters (e.g. security-sensitive handlers), use `req.body` and `req.query` directly.
   */
  data: SwellData;
  /** URL query parameters (routes) */
  query: { [key: string]: string };

  constructor(originalRequest: Request, context: any);

  initialize(): Promise<void>;

  parseJson(input: string): object;

  /**
   * Wrap values for the $app namespace when writing to standard model extensions.
   * Returns `{ $app: { [appId]: values } }`. Pass `appId` as the first argument to target another app.
   * @throws if values is not a plain object (arrays, class instances, null, and primitives are rejected)
   */
  appValues(values: object): { $app: { [appId: string]: object } };
  appValues(
    appId: string,
    values: object,
  ): { $app: { [appId: string]: object } };

  /**
   * Build a rejection for a `before:` hook. Throw the result to block the write; the API caller gets `code`, `message` and `status`.
   * `status` must be 400–499; anything else coerces to 422. Rejections from `after:` hooks are ignored.
   */
  reject(
    code: string,
    message: string,
    options?: SwellRejectOptions,
  ): SwellRejection;
}

/** OAuth through Swell's relay (`req.oauth`) */
export interface SwellOAuth {
  /**
   * Start a connection. Swell keeps what the state stands for (this store,
   * environment and install, the callback and `data`) for 10 minutes, for one
   * use. Send `state` and `redirectUri` to the provider.
   */
  start(options: SwellOAuthStartOptions): Promise<SwellOAuthStart>;
  /**
   * Set only on the call Swell's relay makes to the callback function after
   * the provider's redirect, otherwise null: no call through Swell can set it.
   * A request sent straight to the function's worker can, but without the
   * app's real secrets or token, so trust `params` and `data` only once the
   * provider has accepted the code exchange. The callback answers
   * `SwellOAuthCallbackResult`; one that throws or answers 400 or more shows
   * the merchant an error page with a link back to the app.
   */
  callback: SwellOAuthCallback | null;
}

/** What the callback function answers on the relay's call */
export interface SwellOAuthCallbackResult {
  /**
   * Where the merchant's window goes next: the app's page in the dashboard
   * (`req.app.admin_url`, or a path or query under it, such as
   * `?tab=settings`) or the app's frontend in that store. Any other URL, or
   * none, opens the app's dashboard page.
   */
  redirect?: string;
}

export interface SwellOAuthStartOptions {
  /** Name of the app's route function that gets the redirect; it is called with GET */
  callback: string;
  /** JSON up to 2 KB for the callback, such as a PKCE `code_verifier`; never sent to the browser */
  data?: unknown;
}

export interface SwellOAuthStart {
  /** Opaque, single-use state to send to the provider */
  state: string;
  /** The app's callback URL to send to the provider, as registered with it (`swell app info`) */
  redirectUri: string;
  /** When the state expires */
  expiresAt: string;
}

export interface SwellOAuthCallback {
  /**
   * Every parameter the provider sent (query string or form post), as raw
   * strings. Which ones depends on the answer: `code` on success, `error`
   * when the merchant cancels.
   */
  params: Readonly<Record<string, string | undefined>>;
  /** The `data` passed to `start()` */
  data: unknown;
  /** The callback function's name */
  name: string;
  /** The `redirect_uri` sent to the provider (`start()`'s `redirectUri`), for the token request */
  redirectUri: string;
}

export type SwellRequestMethod = "get" | "put" | "post" | "delete";

/**
 * Model triggers also get `$event` (see `SwellEvent`, e.g. `req.data.$event as SwellEvent`), and
 * `before:updated` / `after:updated` hooks get `$record`, the record before the write (absent on
 * create and delete, so check with `if (!$record)`). Both are untyped here.
 */
export interface SwellData {
  /** set when an admin user runs an app action (`action` functions) */
  $action?: SwellActionContext;
  /**
   * Set for the functions of a channel app (`type: channel` in swell.json) on product events:
   * whether the one sales channel the installation is bound to carries the product now, that is,
   * it is active and in the channel by the channel's mode and selection. The selection is shared
   * by every app bound to that channel. `false` on `product.deleted`, and while the merchant hasn't
   * bound the installation to a channel. Absent for other apps' functions.
   */
  $in_channel?: boolean;
  [key: string]: any;
}

/** The mode of a sales channel: `"all"` carries every active product not left out, `"selected"` only the products added */
export type SwellSalesChannelMode = "all" | "selected";

export interface SwellSettings {
  /**
   * Set by the platform in the settings of a channel app (`type: channel` in swell.json), read only:
   * the sales channel the merchant bound the installation to, keyed by its slug, with the channel's
   * mode and display name. One entry in v1; `{}` until the merchant binds the installation, and
   * after it is uninstalled. `mode` is `null` while the merchant's new channel is being created; the
   * channel carries no products until its first mode is set and `sales_channel.mode_updated` comes.
   * The slug may differ from the one swell.json proposes (`tiktok2` for `tiktok`): pass this one in
   * `$sales_channel: { channel: slug }`. A write of it is ignored. Absent in other apps' settings.
   */
  sales_channels?: {
    [slug: string]: { mode: SwellSalesChannelMode | null; name: string };
  };
  [key: string]: any;
}

/**
 * `req.data` of `sales_channel.mode_updated`, which a channel app's functions get when the channel
 * it is bound to needs a full sync: the merchant chose or switched the channel's mode or reset its
 * selection, or the installation joined the channel or was turned back on. A reset, a join and a
 * resume send equal modes. Delivery may repeat: reconcile the whole catalog on every delivery.
 */
export interface SwellSalesChannelModeUpdated {
  /** the slug of the channel the installation is bound to */
  channel: string;
  /** the channel's mode now */
  mode: SwellSalesChannelMode;
  /** the mode before; `null` when the merchant chose the first mode of a new channel */
  previous_mode: SwellSalesChannelMode | null;
}

/**
 * Sent as `req.data.$action` when an admin user runs an app action: to `action` functions, and to the workflow runs that actions start.
 * The platform checks it against the installed app's action declaration: it sets `id`, `source`, `collection`/`settings` and `user_id`
 * from the declaration and the signed-in user, and refuses a `record_id` that is not a record of `collection`. `selection` is what the admin user selected.
 * Values entered in the action's `modal.fields` arrive at the top level of `req.data`.
 */
export interface SwellActionContext {
  /** `id` of the declared action */
  id: string;
  /** `settings`: a settings file's `actions`; `field`: a `type: "action"` field; `list`/`record`: a content view's `actions` or `extra_actions`; `bulk`: a list view's `bulk_actions` */
  source: "settings" | "field" | "list" | "record" | "bulk";
  /** collection of the records the content model that declares the action shows (e.g. `products`, `apps/<app_id>/<name>` for app-owned collections, or `products:variants` for content of a child collection); set unless the action is declared in a settings file */
  collection?: string;
  /** name of the settings file that declares the action; set for settings actions and settings action fields */
  settings?: string;
  /** id of the record of `collection` the action ran on, which the platform checks; set for record actions and for action fields in content files */
  record_id?: string;
  /** records selected in the list; set for bulk actions. From the admin user's request: treat the ids and query as input */
  selection?: {
    /** `true` when the user selected every record matching the list's search and filters */
    all: boolean;
    /** selected record ids, when `all` is `false`; informational, since `query` already selects them */
    ids?: string[];
    /** record ids unchecked after selecting all, when `all` is `true`; informational, since `query` already excludes them */
    except_ids?: string[];
    /** number of selected records shown in the admin when the action ran (informational); `null` when unknown */
    count: number | null;
    /** always set: exactly the filter the admin's own bulk operations use for this selection (the list's search and filters, with the selected or unchecked ids in a top-level `$and`), without paging, sort or other list presentation params. Pass it to `req.swell.get` as is with your own paging, e.g. `req.swell.get("/products", { ...query, limit: 100, page })`. To add conditions, append them to `query.$and`, e.g. `{ ...query, $and: [...(query.$and || []), condition] }`: replacing `query.$and` or `query.where` drops the selected ids or the list's filters */
    query: { [key: string]: any };
  };
  /** id of the admin user who ran the action */
  user_id: string;
}

/** Platform API client */
export declare class SwellAPI {
  request: SwellRequest;
  baseUrl: string;
  basicAuth: string;
  context: any;

  constructor(req: SwellRequest, context: any);

  toBase64(inputString: string): string;

  stringifyQuery(queryObject: Record<string, any>, prefix?: string): string;

  makeRequest(
    method: SwellRequestMethod,
    url: string,
    data?: any,
  ): Promise<any>;

  /** A read of an id that does not exist resolves empty, so test `if (!record)` */
  get(url: string, query?: any): Promise<any>;

  put(url: string, data: any): Promise<any>;

  post(url: string, data: any): Promise<any>;

  delete(url: string, data?: any): Promise<any>;

  /**
   * Read app settings. With no argument, returns the current app's settings.
   * Pass another app's id to read a different installed app's settings (cross-app).
   */
  settings(id?: string): Promise<SwellSettings>;

  /**
   * Atomic multi-operation write (`POST /:transaction`). Max 10 operations; if any fails, the whole
   * transaction rolls back and no partial writes are committed. Errors carry stable codes
   * (`transaction_conflict`, `transaction_throttled`, `transaction_timeout`, `transaction_op_failed`) and
   * `op_index` identifying the failed operation. Child operations fire no per-record webhooks or
   * app functions; a successful transaction emits one `transaction.committed` event for the bundle.
   */
  transaction(
    ops: Array<{ method: SwellRequestMethod; url: string; data?: any }>,
    options?: { retry?: boolean },
  ): Promise<any>;

  workflows: SwellWorkflowsAPI;
}

/** Start workflow instances from app functions. */
export interface SwellWorkflowsAPI {
  /**
   * Start a workflow instance by name. `params` are passed through as `req.data` inside the workflow, less a `$action` key;
   * they must be JSON-serializable and at most 128 KB: invalid params reject with `workflow_params_unserializable` or
   * `workflow_params_too_large` before any instance is created.
   */
  create(
    workflowName: string,
    params?: unknown,
  ): Promise<SwellWorkflowCreateResult>;
}

export interface SwellWorkflowCreateResult {
  id: string;
  status: "active";
}

/** Request context passed to a workflow's `run(req, step)` */
export interface SwellWorkflowRequest {
  id: string;
  appId: string;
  /** `"test"` in the test environment, null in live */
  environmentId: string | null;
  store: {
    id: string;
    admin_url?: string;
    url?: string;
  };
  app: SwellApp;
  /**
   * params passed to `workflows.create()`; for runs started by an app action, the action's `modal.fields` values and `$action` (see `SwellActionContext`).
   * Only a run that an action starts has `$action`.
   */
  data: unknown;
  workflow: {
    workflow_id: string;
    workflow_name: string;
    workflow_instance_id: string;
    /** `action` when an app action started the run; `function` when a function called `workflows.create()` */
    trigger: "function" | "action";
    request_id: string;
  };
  /** workflows never run under `swell app dev` */
  isLocalDev: false;
  swell: SwellWorkflowAPI;

  /**
   * Wrap values for the $app namespace when writing to standard model extensions.
   * Returns `{ $app: { [appId]: values } }`. Pass `appId` as the first argument to target another app.
   * @throws if values is not a plain object (arrays, class instances, null, and primitives are rejected)
   */
  appValues(values: object): { $app: { [appId: string]: object } };
  appValues(
    appId: string,
    values: object,
  ): { $app: { [appId: string]: object } };
}

/**
 * Platform client inside a workflow: a narrower surface than a function's. A write refused by
 * validation throws an error whose `status` (400) and `body` (the field errors) are those a
 * function's gets, though not its class or message, and its step is not retried
 */
export interface SwellWorkflowAPI {
  get<T = unknown>(path: string, data?: unknown): Promise<T>;
  post<T = unknown>(path: string, data?: unknown): Promise<T>;
  put<T = unknown>(path: string, data?: unknown): Promise<T>;
  delete<T = unknown>(path: string, data?: unknown): Promise<T>;
  settings(): Promise<SwellSettings>;
}

/** Durable step runner. Each `step.do(name, fn)` executes once: its result is recorded and not re-run on retry. */
export interface SwellWorkflowStep {
  do<T>(
    name: string,
    options: SwellWorkflowStepOptions,
    callback: () => Promise<T>,
  ): Promise<T>;

  do<T>(name: string, callback: () => Promise<T>): Promise<T>;

  /** e.g. `"30 seconds"`; pauses without holding compute */
  sleep(name: string, duration: string | number): Promise<void>;

  sleepUntil(name: string, date: Date | string | number): Promise<void>;
}

export interface SwellWorkflowStepOptions {
  retries?: {
    limit: number;
    delay: string | number;
    backoff?: "constant" | "linear" | "exponential";
  };
  timeout?: string | number;
}

export interface SwellErrorOptions {
  method?: string;
  endpointUrl?: string;
  status?: number;
  code?: string;
  /** Set false on event-triggered functions to record the failure without scheduling further retries. */
  retry?: boolean;
  /** Seconds to put off the next call of an event-triggered function, up to 12 hours; it is never called sooner than its retry schedule. Sent as `Retry-After`. */
  retryAfter?: number;
}

export interface SwellRejectOptions {
  status?: number;
}

/**
 * Thrown by `req.swell.*` on non-2xx responses (and on non-GET 2xx responses containing `errors`).
 * User code can also throw this to return error responses.
 * On event-triggered functions, throw with `retry: false` to record the failed delivery
 * (with its real status and message) without scheduling further retries, or with
 * `retryAfter` to put off the next call by that many seconds.
 */
export declare class SwellError extends Error {
  status: number;
  /** structured response payload when the error was constructed from a non-string */
  body?: unknown;
  /** stable error code from `options.code` or the response's `error.code` (e.g. `transaction_conflict`) */
  code?: string;
  retry?: boolean;
  retryAfter?: number;
  /** `true` for `transaction_conflict` and `transaction_throttled` */
  readonly isRetryable: boolean;

  constructor(message: string | object, options?: SwellErrorOptions);
}

export declare class SwellRejection extends Error {
  status: number;
  code: string;
  body: {
    $reject: {
      code: string;
      message: string;
      status: number;
    };
  };

  constructor(code: string, message: string, options?: SwellRejectOptions);
}

export interface SwellResponseOptions extends ResponseInit {
  status?: number;
  headers?: HeadersInit;
}

/** Response helper for custom status/headers; preferred over native Response */
export declare class SwellResponse extends Response {
  constructor(
    data: string | object | undefined,
    options?: SwellResponseOptions,
  );
}

export type SwellHandlerResult = Response | SwellData | string | void;

export type SwellHandler = (
  req: SwellRequest,
  context?: any,
) => SwellHandlerResult | Promise<SwellHandlerResult>;

export interface SwellPaymentMethodInfo {
  readonly id: string;
  readonly name?: string;
  readonly mode?: string;
}

/** The `context` of a payment method's component, in `checkout.payment.methods` or `checkout.payment.button`. */
export interface SwellPaymentContext<TCart extends object = Record<string, unknown>> {
  /**
   * The place the component stands in: `checkout.payment.methods`, inside the method's option, or
   * `checkout.payment.button`, in place of the checkout's Pay button while the method is chosen.
   */
  readonly target: string;
  readonly cart: TCart & {
    readonly account_id?: string;
    readonly currency?: string;
    readonly capture_total?: number;
  };
  readonly method?: SwellPaymentMethodInfo;
  /** The hostname (no scheme, no port) of the page that shows the component; for a checkout on a custom domain, that domain. */
  readonly domain: string;
  /** In `checkout.payment.button`: the text of the checkout's Pay button, such as "Pay $25.00", in the shopper's language. */
  readonly label?: string;
}

export interface SwellPaymentSubmitData {
  readonly billing: Record<string, unknown>;
}

export interface SwellPaymentRedirectData {
  readonly params: Record<string, string>;
}

/** What a payment component's `submit` and `redirect` handlers return: merged into the cart's billing. */
export interface SwellPaymentSubmitResult {
  readonly billing: Record<string, unknown>;
}

/** The `context` of a component in a checkout place. The app's own fields reach it as `value`, not here. */
export interface SwellCheckoutContext {
  /** The place the merchant put the component in, e.g. `checkout.summary.totals.before`. */
  readonly target: string;
  readonly cart: SwellCheckoutCart;
  readonly step: "contact" | "delivery" | "payment" | "confirmation";
  /** The cart item in `checkout.summary.items`, the order item in `checkout.confirmation.items`. */
  readonly item?: SwellCheckoutCartItem;
  /** The app's own delivery option, in `checkout.delivery.methods`. */
  readonly method?: { readonly id: string; readonly name?: string };
  /** The placed order, on the confirmation page. */
  readonly order?: SwellCheckoutOrder;
  /** The hostname (no scheme, no port) of the page that shows the component; for a checkout on a custom domain, that domain. */
  readonly domain: string;
}

export interface SwellCheckoutAddress {
  readonly first_name?: string;
  readonly last_name?: string;
  readonly name?: string;
  readonly company?: string;
  readonly address1?: string;
  readonly address2?: string;
  readonly city?: string;
  readonly state?: string;
  readonly zip?: string;
  readonly country?: string;
  readonly phone?: string;
}

/** The cart's public fields, as storefronts read them. Amounts are in the cart's `currency`. */
export interface SwellCheckoutCart {
  readonly currency: string;
  readonly items: readonly SwellCheckoutCartItem[];
  readonly item_quantity?: number;
  readonly sub_total?: number;
  readonly discount_total?: number;
  readonly shipment_price?: number;
  readonly shipment_discount?: number;
  readonly shipment_total?: number;
  readonly tax_total?: number;
  readonly tax_included_total?: number;
  readonly giftcard_total?: number;
  readonly account_credit_amount?: number;
  readonly grand_total: number;
  /** What the payment captures: the grand total less gift cards and account credit. */
  readonly capture_total?: number;
  readonly coupon_code?: string | null;
  readonly discounts?: readonly {
    readonly type?: string;
    readonly source_id?: string;
    readonly amount?: number;
    /** The label the shopper sees, set by a discount app. */
    readonly name?: string;
    /** A discount on shipping, set by a discount app. */
    readonly shipping?: boolean;
  }[];
  readonly giftcards?:
    | readonly {
        /** Names the gift card in `cart.removeGiftcard(id)`. */
        readonly id: string;
        readonly last4?: string;
        readonly amount?: number;
      }[]
    | null;
  /** The cart has items to ship. */
  readonly shipment_delivery?: boolean;
  /** The delivery options offered for the shipping address. */
  readonly shipment_rating?: {
    readonly services?: readonly {
      readonly id: string;
      readonly name: string;
      readonly price: number;
      readonly description?: string;
      readonly pickup?: boolean;
    }[];
  } | null;
  /** The address and the chosen delivery option. */
  readonly shipping?: SwellCheckoutAddress & {
    readonly service?: string;
    readonly service_name?: string;
    readonly price?: number;
    readonly pickup?: boolean;
  };
  readonly billing?: SwellCheckoutAddress & { readonly method?: string };
  /** The signed-in shopper. */
  readonly account?: {
    readonly email?: string;
    readonly first_name?: string;
    readonly last_name?: string;
    readonly name?: string;
    readonly phone?: string;
  } | null;
}

export interface SwellCheckoutCartItem {
  /** Names the item in cart actions such as `cart.updateItem(id, item)`. */
  readonly id: string;
  readonly product_id: string;
  readonly variant_id?: string;
  readonly quantity: number;
  readonly price: number;
  readonly price_total: number;
  readonly discount_total?: number;
  readonly product?: {
    readonly name?: string;
    readonly images?: readonly { readonly file?: { readonly url?: string } }[];
  };
  readonly variant?: {
    readonly name?: string;
    readonly images?: readonly { readonly file?: { readonly url?: string } }[];
  };
  readonly options?: readonly { readonly name?: string; readonly value?: string }[];
  /** A subscription item's plan. */
  readonly purchase_option?: {
    readonly type?: string;
    readonly plan_description?: string;
  };
}

/** The order's fields the confirmation page shows. */
export interface SwellCheckoutOrder {
  readonly number?: string;
  readonly status?: string;
  readonly currency?: string;
  readonly items?: readonly SwellCheckoutCartItem[];
  readonly sub_total?: number;
  readonly discount_total?: number;
  readonly shipment_total?: number;
  readonly tax_total?: number;
  readonly grand_total?: number;
  readonly shipping?: SwellCheckoutCart["shipping"];
  readonly billing?: SwellCheckoutAddress & {
    readonly method?: string;
    readonly card?: { readonly brand?: string; readonly last4?: string };
  };
  readonly account?: SwellCheckoutCart["account"];
}

/** A cart item as the cart methods take it, named by product, variant and options. The server sets its price. */
export interface SwellCheckoutCartItemInput {
  /** The cart item it keeps, in `setItems`; a new item has none. */
  readonly id?: string;
  readonly product_id?: string;
  readonly variant_id?: string;
  readonly options?: readonly {
    readonly id?: string;
    readonly name?: string;
    readonly value?: string;
  }[];
  readonly quantity?: number;
  readonly metadata?: Record<string, unknown>;
}

/**
 * The methods that change the cart, named and shaped as in swell-js. The checkout runs each as the shopper's own change:
 * one at a time with its other cart writes, once a payment in progress ends, under the same rules (prices, stock,
 * limits, coupon rules). Each resolves once the checkout shows the new cart and every component has it in
 * `context.cart`, with that cart. A refusal, such as an item out of stock or a coupon that does not apply, rejects with
 * the server's message, which the checkout leaves to the component to show; so does a cart whose order is placed. A
 * payment method's own component that calls one while its payment runs is refused at once.
 */
export interface SwellCheckoutCartMethods {
  addItem(item: SwellCheckoutCartItemInput): Promise<SwellCheckoutCart>;
  /** Changes the cart item `id`, such as its quantity or options. */
  updateItem(
    id: string,
    item: SwellCheckoutCartItemInput,
  ): Promise<SwellCheckoutCart>;
  removeItem(id: string): Promise<SwellCheckoutCart>;
  /** Makes `items` the cart's items: one with an `id` keeps that cart item, one without is new, and the rest go. */
  setItems(
    items: readonly SwellCheckoutCartItemInput[],
  ): Promise<SwellCheckoutCart>;
  /** Applies a code: a gift card's, else a coupon's. */
  applyCoupon(code: string): Promise<SwellCheckoutCart>;
  removeCoupon(): Promise<SwellCheckoutCart>;
  applyGiftcard(code: string): Promise<SwellCheckoutCart>;
  /** Removes the gift card `id` of `cart.giftcards`. */
  removeGiftcard(id: string): Promise<SwellCheckoutCart>;
}

/** The cart methods of a payment method's component: those of every checkout component, and `submitOrder`. */
export interface SwellPaymentCartMethods extends SwellCheckoutCartMethods {
  /**
   * Places the order as the checkout's Pay button does, with `billing` merged into the cart's billing, as a `submit`
   * handler's result is: the checkout checks its form, saves the cart, recalculates it and places the order. Resolves
   * with the placed order, as swell-js's `cart.submitOrder()` does. Rejects with the checkout's message, such as a
   * field error, an unfinished step or a total that changed since the component last rendered, or with the order's
   * error. Only the chosen method's component in `checkout.payment.button` gets it, and one call runs at a time.
   */
  submitOrder?(data?: {
    readonly billing?: Record<string, unknown>;
  }): Promise<SwellCheckoutOrder>;
}

/** The checkout methods of a payment method's component. */
export interface SwellPaymentCheckoutMethods {
  /**
   * Checks, as the checkout's Pay button does first, whether the checkout could place the order now, without the
   * server: call it in the button's click handler before the provider's window opens. Resolves with true, or with false
   * once the checkout showed the shopper what to fix, as a press of Pay shows it: the field errors, the step's message,
   * or an unfinished earlier step, which opens. False while an order is being placed. The server's checks still run in
   * `cart.submitOrder`. Rejects when the method is no longer the chosen one. Only the chosen method's component in
   * `checkout.payment.button` gets it.
   */
  validate?(): Promise<boolean>;
}

/**
 * What a component the merchant placed in the checkout, or a shipping extension's component inside its delivery option,
 * gets on top of the props of every component.
 */
export interface SwellCheckoutComponentProps {
  readonly context: SwellCheckoutContext;
  /** Changes the cart on the checkout steps. Missing on the order page, whose cart is the placed order. */
  readonly cart?: SwellCheckoutCartMethods;
}
