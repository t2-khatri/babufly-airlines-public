export interface Env {
 DB: D1Database;
 ASSETS: Fetcher;
 ACCESS_TEAM_DOMAIN?: string;
 ACCESS_AUD?: string;
}
export interface Identity { userId: string; displayName: string }
