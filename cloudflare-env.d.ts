declare namespace Cloudflare {
  interface Env {
    ANALYTICS_TOKEN?:string;
    ANALYTICS_ACCOUNT?:string;
    ANALYTICS_ZONE?:string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
    ENVIRONMENT?: string;
    DEV_ADMIN_EMAIL?: string;
    ADMIN_EMAILS?: string;
    CF_ACCESS_TEAM_DOMAIN?: string;
    CF_ACCESS_AUD?: string;
    TURNSTILE_SITE_KEY?: string;
    TURNSTILE_SECRET_KEY?: string;
  }
}
