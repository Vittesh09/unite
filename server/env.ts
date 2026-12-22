/** The parts of Cloudflare this uses, written out so their types don't clash with the browser's. */
export interface Statement { bind(...values: unknown[]): Statement; run(): Promise<{ meta: { changes: number } }>; all<T>(): Promise<{ results: T[] }>; first<T>(): Promise<T | null> }
export interface Database { prepare(sql: string): Statement; batch(list: Statement[]): Promise<unknown> }

export interface Env {
  DB: Database;
  LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  ORDERS?: string; SITE: string;
  TEAM_DOMAIN?: string; POLICY_AUD?: string;
  RAZORPAY_KEY_ID?: string; RAZORPAY_KEY_SECRET?: string; RAZORPAY_WEBHOOK_SECRET?: string;
  /** Only set when testing against a stand-in. */
  RAZORPAY_API?: string;
}

export type State = 'unpaid' | 'paid' | 'printing' | 'sent' | 'delivered' | 'refunded';
export interface Order {
  number: string; size: string; amount: number; currency: string; state: State; razorpay_order: string | null; payment: string | null;
  name: string | null; phone: string | null; email: string | null; line1: string | null; line2: string | null; city: string | null; region: string | null; pin: string | null; poster: string | null;
  created: number; paid: number | null; printing: number | null; sent: number | null; delivered: number | null; refunded: number | null; erased: number | null;
  problem: string | null; settled: string | null;
}
export const DAY = 86_400_000;
